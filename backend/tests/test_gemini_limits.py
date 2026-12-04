import asyncio
from types import SimpleNamespace
from unittest.mock import AsyncMock

from google.genai.errors import ClientError
import pytest

from app.config import Settings
from app.providers import llm, rate_limiter
from app.schemas import CompanyProfile


def google_429(quota_id: str, retry_delay: str = "12.250s") -> ClientError:
    return ClientError(429, {"error": {
        "code": 429,
        "status": "RESOURCE_EXHAUSTED",
        "details": [
            {"@type": "type.googleapis.com/google.rpc.QuotaFailure", "violations": [{"quotaId": quota_id}]},
            {"@type": "type.googleapis.com/google.rpc.RetryInfo", "retryDelay": retry_delay},
        ],
    }})


@pytest.mark.asyncio
async def test_gemini_per_minute_uses_retry_info_jitter_and_three_retries(monkeypatch) -> None:
    error = google_429("GenerateContentInputTokensPerModelPerMinute-FreeTier")
    assert rate_limiter.classify_llm_error(error) == "minute_rate_limit"
    router = llm.LLMRouter(keys=llm.BYOKKeys(gemini_api_key="fixture", groq_api_key="optional-fixture"))
    gemini = AsyncMock(side_effect=error)
    groq = AsyncMock(return_value=llm.LLMCallResult(CompanyProfile(company_name="TestCo"), "groq", "fixture", 1))
    monkeypatch.setattr(router, "_call_gemini", gemini)
    monkeypatch.setattr(router, "_call_groq", groq)
    limiter = SimpleNamespace(acquire=AsyncMock())
    slots = asyncio.Semaphore(3)
    monkeypatch.setattr(llm, "_gemini_gate", lambda *_: (limiter, slots))
    sleep = AsyncMock()
    monkeypatch.setattr(rate_limiter.asyncio, "sleep", sleep)
    monkeypatch.setattr(rate_limiter.random, "uniform", lambda *_: 0.25)

    result = await router.generate_structured(system_prompt="s", user_prompt="u", response_model=CompanyProfile)

    assert result.provider == "groq"
    assert gemini.await_count == limiter.acquire.await_count == router.rate_limit_hits == 4
    assert groq.await_count == router.failover_count == 1
    assert router.request_attempts_by_stage == {"unattributed": {"gemini": 4, "groq": 1}}
    assert [call.args[0] for call in sleep.await_args_list] == [12.5, 12.5, 12.5]


@pytest.mark.asyncio
async def test_gemini_minute_retry_does_not_shorten_google_delay(monkeypatch) -> None:
    error = google_429("GenerateRequestsPerMinutePerProjectPerModel-FreeTier", "30s")
    attempt = AsyncMock(side_effect=error)
    sleep = AsyncMock()
    monkeypatch.setattr(rate_limiter.asyncio, "sleep", sleep)

    with pytest.raises(ClientError) as caught:
        await rate_limiter.retry_with_backoff(attempt, total_timeout_sec=1, retry_minute_limits=True)

    assert caught.value is error
    assert attempt.await_count == 1
    sleep.assert_not_awaited()


@pytest.mark.asyncio
async def test_gemini_daily_quota_is_never_retried_and_can_fail_over(monkeypatch) -> None:
    settings = Settings(_env_file=None, gemini_rpm_limit=60_000)
    monkeypatch.setattr(llm, "get_settings", lambda: settings)
    error = google_429("GenerateRequestsPerDayPerProjectPerModel-FreeTier")
    assert rate_limiter.classify_llm_error(error) == "daily_quota"
    router = llm.LLMRouter(keys=llm.BYOKKeys(gemini_api_key="fixture", groq_api_key="optional-fixture"))
    gemini = AsyncMock(side_effect=error)
    groq = AsyncMock(return_value=llm.LLMCallResult(CompanyProfile(company_name="TestCo"), "groq", "fixture", 1))
    monkeypatch.setattr(router, "_call_gemini", gemini)
    monkeypatch.setattr(router, "_call_groq", groq)

    result = await router.generate_structured(system_prompt="s", user_prompt="u", response_model=CompanyProfile)

    assert result.provider == "groq"
    assert gemini.await_count == groq.await_count == 1
    assert router.rate_limit_hits == router.failover_count == 1


@pytest.mark.parametrize("status", [500, 503])
@pytest.mark.asyncio
async def test_overload_uses_exponential_backoff_and_is_never_quota(monkeypatch, status) -> None:
    # A server status takes precedence even when the payload mistakenly mentions quota.
    error = ClientError(status, {"error": {"code": status, "status": "RESOURCE_EXHAUSTED", "message": "server overloaded"}})
    assert rate_limiter.classify_llm_error(error) == "overload"
    assert not rate_limiter.is_rate_limit_error(error)
    attempt = AsyncMock(side_effect=error)
    sleep = AsyncMock()
    monkeypatch.setattr(rate_limiter.asyncio, "sleep", sleep)

    with pytest.raises(ClientError):
        await rate_limiter.retry_with_backoff(attempt, retry_minute_limits=True)

    assert attempt.await_count == 4
    assert [call.args[0] for call in sleep.await_args_list] == [1, 2, 4]


@pytest.mark.asyncio
async def test_shared_gemini_in_flight_limit_across_runs(monkeypatch) -> None:
    settings = Settings(_env_file=None, gemini_rpm_limit=60_000, gemini_max_in_flight=3)
    monkeypatch.setattr(llm, "get_settings", lambda: settings)
    peak = active = 0
    filled = asyncio.Event()
    release = asyncio.Event()

    async def fake_gemini(**kwargs):
        nonlocal peak, active
        active += 1
        peak = max(peak, active)
        if active == 3:
            filled.set()
        try:
            await release.wait()
            return llm.LLMCallResult(CompanyProfile(company_name="TestCo"), "gemini", "fixture", 1)
        finally:
            active -= 1

    tasks = []
    for _ in range(5):
        router = llm.LLMRouter(keys=llm.BYOKKeys(gemini_api_key="fixture"))
        monkeypatch.setattr(router, "_call_gemini", fake_gemini)
        tasks.append(asyncio.create_task(router.generate_structured(system_prompt="s", user_prompt="u", response_model=CompanyProfile)))
    try:
        await asyncio.wait_for(filled.wait(), timeout=2)
        await asyncio.sleep(0.01)
        assert active == peak == 3
    finally:
        release.set()
        await asyncio.gather(*tasks)


def test_local_router_does_not_resolve_the_production_key(monkeypatch) -> None:
    settings = Settings(_env_file=None, app_environment="development", gemini_api_key="production-fixture", gemini_dev_api_key="")
    monkeypatch.setattr(llm, "get_settings", lambda: settings)
    router = llm.LLMRouter()
    assert "gemini" not in router.available_providers()
    settings.gemini_dev_api_key = "separate-project-fixture"
    assert router._resolve_key("gemini") == "separate-project-fixture"
