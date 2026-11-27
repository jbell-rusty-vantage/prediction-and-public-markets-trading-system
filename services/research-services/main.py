from __future__ import annotations

from dataclasses import dataclass
from typing import Protocol, assert_type





class Named(Protocol):
    """Structural type: anything with a readable name."""

    @property
    def name(self) -> str: ... 


@dataclass(frozen=True, slots=True)
class ResearchRun:
    """Example domain type with full annotations."""

    name: str
    samples: int

    def rate(self) -> float:
        if self.samples <= 0:
            return 0.0
        return min(1.0, self.samples / 1000.0)


def label(entity: Named) -> str:
    return entity.name.strip().lower()


def main() -> None:
    run = ResearchRun(name="  smoke-test  ", samples=42)
    title: str = label(run)

    # Static assertions checked by Pyright / Pylance in the editor and by `uv run pyright`.
    assert_type(run, ResearchRun)
    assert_type(title, str)

    print(f"{title}: rate={run.rate():.4f}")


if __name__ == "__main__":
    main()
