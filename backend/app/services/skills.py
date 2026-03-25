"""Load Agent Skills (SKILL.md) text into supervisor prompts."""

from __future__ import annotations

from pathlib import Path

_SKILLS_ROOT = Path(__file__).resolve().parents[2] / "skills"


def read_skill(skill_dir: str) -> str:
    path = _SKILLS_ROOT / skill_dir / "SKILL.md"
    if not path.is_file():
        return ""
    return path.read_text(encoding="utf-8")


def build_skills_block() -> str:
    parts = []
    for name in ("web_research", "session_summarize", "rag"):
        text = read_skill(name)
        if text.strip():
            parts.append(f"### Skill: {name}\n\n{text.strip()}")
    if not parts:
        return ""
    return "\n\n".join(parts)
