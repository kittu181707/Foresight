"""Per-provider circuit state for a single async server worker."""

from dataclasses import dataclass
from time import monotonic


@dataclass
class ProviderCircuit:
    failures: int = 0
    open_until: float = 0.0
    generation: int = 0
    probing: bool = False
    quota_limited: bool = False

    def ready(self) -> bool:
        return not self.probing and monotonic() >= self.open_until

    def acquire(self) -> int | None:
        if not self.ready():
            return None
        if self.open_until:
            self.probing = True
        return self.generation

    def succeeded(self, generation: int) -> None:
        if generation == self.generation:
            self.failures = 0
            self.open_until = 0.0
            self.probing = False
            self.quota_limited = False

    def failed(self, generation: int, *, quota_limited: bool = False) -> None:
        if generation == self.generation:
            self.failures += 1
            if self.failures >= 3:
                self.open_until = monotonic() + 60.0
                self.quota_limited = quota_limited
                self.generation += 1  # Ignore late results from calls already in flight.
                self.probing = False

    def release(self, generation: int) -> None:
        if generation == self.generation:
            self.probing = False
