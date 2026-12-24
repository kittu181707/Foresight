import pytest

from foresight import bedrock, insights, providers


def test_bedrock_chat_returns_structured_text(monkeypatch):
    def fake_post(path, payload, timeout=180):
        assert path.endswith("/converse")
        assert payload["outputConfig"]["textFormat"]["type"] == "json_schema"
        assert payload["messages"][0]["role"] == "user"
        return {
            "stopReason": "end_turn",
            "output": {"message": {"content": [{"text": '{"ok":true}'}]}},
            "usage": {"inputTokens": 1000, "outputTokens": 200},
        }

    monkeypatch.setattr(bedrock, "post", fake_post)
    reply = bedrock.chat(
        "us.amazon.nova-2-lite-v1:0",
        [
            {"role": "system", "content": "Return JSON."},
            {"role": "user", "content": "Say ok"},
        ],
        {"type": "object", "properties": {"ok": {"type": "boolean"}}, "required": ["ok"]},
        0.2,
        200,
    )
    assert reply["message"]["content"] == '{"ok":true}'
    assert reply["usage"]["cost"] > 0


def test_provider_defaults_to_openrouter_without_aws(monkeypatch):
    monkeypatch.delenv("FORESIGHT_PROVIDER", raising=False)
    monkeypatch.delenv("FORESIGHT_CHAT_KEY", raising=False)
    monkeypatch.delenv("FORESIGHT_CHAT_URL", raising=False)
    monkeypatch.delenv("OPENROUTER_API_KEY", raising=False)
    monkeypatch.setattr(bedrock, "ready", lambda: False)
    assert providers.provider() == "openrouter"


def test_provider_prefers_openrouter_when_both_keys_exist(monkeypatch):
    monkeypatch.delenv("FORESIGHT_PROVIDER", raising=False)
    monkeypatch.setenv("OPENROUTER_API_KEY", "test-key")
    monkeypatch.setattr(bedrock, "ready", lambda: True)
    assert providers.provider() == "openrouter"


def test_provider_uses_bedrock_when_only_aws_credentials_exist(monkeypatch):
    monkeypatch.delenv("FORESIGHT_PROVIDER", raising=False)
    monkeypatch.delenv("OPENROUTER_API_KEY", raising=False)
    monkeypatch.delenv("FORESIGHT_CHAT_KEY", raising=False)
    monkeypatch.delenv("FORESIGHT_CHAT_URL", raising=False)
    for role in ("MARKET", "ANALYSIS", "EMBED"):
        monkeypatch.delenv("FORESIGHT_" + role + "_MODEL", raising=False)
    monkeypatch.setattr(bedrock, "ready", lambda: True)
    assert providers.provider() == "bedrock"
    assert providers.model("market") == "us.amazon.nova-2-lite-v1:0"
    assert providers.model("embed") == "amazon.titan-embed-text-v2:0"


def test_explicit_openrouter_overrides_bedrock_credentials(monkeypatch):
    monkeypatch.setenv("FORESIGHT_PROVIDER", "openrouter")
    monkeypatch.setattr(bedrock, "ready", lambda: True)
    assert providers.provider() == "openrouter"


def test_compatible_chat_disables_reasoning_budget(monkeypatch):
    captured = {}

    def fake_post(kind, payload):
        captured.update(payload)
        return {
            "choices": [
                {
                    "finish_reason": "stop",
                    "message": {"content": '{"ok":true}'},
                }
            ]
        }

    monkeypatch.setenv("FORESIGHT_PROVIDER", "compatible")
    monkeypatch.setattr(providers, "post", fake_post)
    reply = providers.chat(
        {
            "model": "deepseek-v4.1-flash-1017",
            "messages": [{"role": "user", "content": "Say ok"}],
            "format": {
                "type": "object",
                "properties": {"ok": {"type": "boolean"}},
                "required": ["ok"],
            },
            "options": {"temperature": 0, "num_predict": 40},
        }
    )
    assert captured["reasoning_effort"] == "none"
    assert reply["message"]["content"] == '{"ok":true}'


def test_rate_limit_is_retryable(monkeypatch):
    class Reply:
        status = 429

        def __init__(self):
            self.headers = {"Retry-After": "2"}

        def close(self):
            return None

        def release_conn(self):
            return None

    monkeypatch.setenv("FORESIGHT_PROVIDER", "compatible")
    monkeypatch.setenv("FORESIGHT_CHAT_URL", "https://example.test/v1/chat/completions")
    monkeypatch.setenv("FORESIGHT_CHAT_KEY", "test-key")
    monkeypatch.setattr(providers._pool, "request", lambda *_, **__: Reply())
    monkeypatch.setattr(providers.time, "sleep", lambda *_: None)
    try:
        with pytest.raises(providers.Deferred, match="rate limit"):
            providers.post("chat", {"model": "demo"})
    finally:
        providers._cooldown = 0.0


def test_converse_messages_keep_system_and_user_turns():
    system, turns = bedrock.converse_messages(
        [
            {"role": "system", "content": "Return JSON."},
            {"role": "user", "content": "Price the offer."},
        ]
    )
    assert system == [{"text": "Return JSON."}]
    assert turns == [{"role": "user", "content": [{"text": "Price the offer."}]}]


def test_grounding_citations_keep_https_sources():
    text, citations = bedrock.text_and_citations(
        {
            "output": {
                "message": {
                    "content": [
                        {
                            "text": "Apple sells devices.",
                            "citationsContent": [
                                {
                                    "citations": [
                                        {
                                            "title": "Apple",
                                            "sourceContent": "Official product page.",
                                            "location": {"web": {"url": "https://www.apple.com/"}},
                                        }
                                    ]
                                }
                            ],
                        }
                    ]
                }
            }
        }
    )
    assert text == "Apple sells devices."
    assert citations[0]["url"] == "https://www.apple.com/"


def test_compatible_inference_reports_wording_without_embeddings(monkeypatch):
    from fastapi.testclient import TestClient

    from foresight.main import create_app

    monkeypatch.setenv("FORESIGHT_PROVIDER", "compatible")
    monkeypatch.setenv("FORESIGHT_CHAT_URL", "https://example.test/v1/chat/completions")
    monkeypatch.setenv("FORESIGHT_CHAT_KEY", "offline-test-placeholder")
    monkeypatch.setenv("FORESIGHT_CHAT_MODEL", "demo")
    monkeypatch.delenv("FORESIGHT_EMBED_MODEL", raising=False)
    monkeypatch.delenv("FORESIGHT_EMBED_URL", raising=False)
    with TestClient(create_app("sqlite://")) as client:
        body = client.get("/api/inference").json()
    assert body["provider"] == "compatible"
    assert body["embedding"] == "wording"
    assert body["configured"] is True


def test_themes_fall_back_to_wording_without_embeddings(monkeypatch):
    monkeypatch.delenv("FORESIGHT_EMBED_MODEL", raising=False)
    monkeypatch.setenv("FORESIGHT_PROVIDER", "compatible")
    monkeypatch.setenv("FORESIGHT_CHAT_MODEL", "demo")
    run = {
        "snapshot": {"rows": [{}, {}]},
        "records": {
            "0.0.0.1": {"choice": "decline", "reason": "The monthly price is too high"},
            "0.1.0.1": {"choice": "decline", "reason": "Price is too high for me"},
            "1.0.0.1": {"choice": "buy", "reason": "The catalog is worth the fee"},
        },
    }
    result = insights.themes(run, 1, all_choices=True)
    assert result["model"] == "wording"
    assert sum(len(group["keys"]) for group in result["groups"]) == 3
