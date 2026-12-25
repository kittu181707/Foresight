"""Tolerant text, JSON and field-extraction helpers for unreliable model output."""

import json
import math
import re

THINK_BLOCK = re.compile(r"<think>[\s\S]*?</think>", re.IGNORECASE)


def clean_text(text) -> str:
    if not isinstance(text, str):
        return ""
    value = THINK_BLOCK.sub("", text)
    if "</think>" in value.lower():
        value = re.split(r"</think>", value, flags=re.IGNORECASE)[-1]
    value = value.strip()
    if value.startswith("```"):
        value = re.sub(r"^```[a-zA-Z0-9_-]*\s*", "", value)
        if value.rstrip().endswith("```"):
            value = value.rstrip()[:-3]
    value = value.replace("```json", "").replace("```JSON", "").replace("```", "")
    return value.strip()


def _balanced_content(text: str, open_index: int):
    opener = text[open_index]
    closer = {"{": "}", "[": "]"}.get(opener)
    if not closer:
        return None
    depth = 0
    in_string = False
    escape = False
    for index in range(open_index, len(text)):
        char = text[index]
        if in_string:
            if escape:
                escape = False
            elif char == "\\":
                escape = True
            elif char == '"':
                in_string = False
            continue
        if char == '"':
            in_string = True
        elif char == opener:
            depth += 1
        elif char == closer:
            depth -= 1
            if depth == 0:
                return text[open_index + 1 : index]
    return None


def slice_container(text: str, key: str, opener: str):
    """Return the inner text of the named JSON object/array found in messy text."""
    match = re.search(rf'"{re.escape(key)}"\s*:\s*{re.escape(opener)}', text)
    if not match:
        return None
    return _balanced_content(text, match.end() - 1)


def extract_json(text):
    """Extract the most plausible JSON object/array from prose-wrapped output."""
    clean = clean_text(text)
    if not clean:
        return None
    attempts = [clean]
    for match in re.finditer(r"```(?:json)?\s*([\s\S]*?)```", clean, re.IGNORECASE):
        attempts.append(match.group(1).strip())
    greedy = re.search(r"\{[\s\S]*\}|\[[\s\S]*\]", clean)
    if greedy:
        attempts.append(greedy.group(0))
    starts = [index for index, char in enumerate(clean) if char in "{["][:10]
    for start in starts:
        content = _balanced_content(clean, start)
        if content is not None:
            attempts.append(clean[start : start + len(content) + 2])
    seen = set()
    for candidate in attempts:
        candidate = candidate.strip()
        if not candidate or candidate in seen:
            continue
        seen.add(candidate)
        try:
            data = json.loads(candidate, strict=False)
        except (json.JSONDecodeError, ValueError, TypeError):
            continue
        if isinstance(data, (dict, list)):
            return data
    return None


def extract_nested_payload(node, expected_keys: set[str]):
    """Recursively find the dictionary containing any expected key."""
    if isinstance(node, dict):
        if any(key in node for key in expected_keys):
            return node
        for value in node.values():
            found = extract_nested_payload(value, expected_keys)
            if found is not None:
                return found
    elif isinstance(node, list):
        for item in node:
            found = extract_nested_payload(item, expected_keys)
            if found is not None:
                return found
    return None


def select_mapping(data, expected_keys: set[str]):
    """Pick the mapping that carries expected fields, unwrapping arbitrary LLM wrappers."""
    if isinstance(data, dict):
        if any(key in data for key in expected_keys):
            return data
        nested = extract_nested_payload(data, expected_keys)
        if isinstance(nested, dict):
            return nested
        return None
    if isinstance(data, list):
        nested = extract_nested_payload(data, expected_keys)
        if isinstance(nested, dict):
            return nested
    return None


def regex_str(text: str, key: str, default: str = "") -> str:
    match = re.search(rf'"{re.escape(key)}"\s*:\s*"((?:[^"\\]|\\.)*)"', text)
    if not match:
        return default
    value = match.group(1)
    value = value.replace('\\"', "'").replace("\\n", " ").replace("\\t", " ")
    value = re.sub(r"\s+", " ", value).strip()
    return value or default


def regex_number(text: str, key: str) -> str | None:
    match = re.search(rf'"{re.escape(key)}"\s*:\s*"?(-?[\d,.]+(?:\s*[km])?)"?', text, re.IGNORECASE)
    return match.group(1) if match else None


def regex_list(text: str, key: str) -> list[str]:
    match = re.search(rf'"{re.escape(key)}"\s*:\s*\[([\s\S]*?)\]', text)
    if not match:
        return []
    return strings_in_array(match.group(1))


def strings_in_array(content: str) -> list[str]:
    items = re.findall(r'"((?:[^"\\]|\\.)*)"', content)
    result = []
    for item in items:
        value = item.replace('\\"', "'").replace("\\n", " ").replace("\\t", " ")
        value = re.sub(r"\s+", " ", value).strip()
        if value:
            result.append(value)
    return result


def first_value(mapping: dict, *keys):
    for key in keys:
        if key in mapping and mapping[key] is not None:
            return mapping[key]
    return None


def as_str(value, default: str = "") -> str:
    if value is None:
        return default
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, str):
        cleaned = re.sub(r"\s+", " ", value).strip()
        return cleaned or default
    if isinstance(value, (int, float)):
        return str(value)
    if isinstance(value, (list, tuple)):
        joined = ", ".join(as_str(item, "") for item in value if as_str(item, ""))
        return joined or default
    if isinstance(value, dict):
        return json.dumps(value, ensure_ascii=False) or default
    text = str(value).strip()
    return text or default


def as_str_list(value) -> list[str]:
    if value is None:
        return []
    if isinstance(value, str):
        text = value.strip()
        if not text:
            return []
        if text.startswith("["):
            try:
                parsed = json.loads(text, strict=False)
                if isinstance(parsed, list):
                    return as_str_list(parsed)
            except (json.JSONDecodeError, ValueError, TypeError):
                pass
        parts = re.split(r"[\n;]+", text)
        return [re.sub(r"\s+", " ", part).strip(" -•") for part in parts if part.strip()]
    if isinstance(value, (list, tuple, set)):
        result = []
        for item in value:
            text = as_str(item, "")
            if text:
                result.append(text)
        return result
    text = as_str(value, "")
    return [text] if text else []


def as_int(value, default: int = 0) -> int:
    if value is None or isinstance(value, bool):
        return default
    if isinstance(value, (int, float)):
        number = float(value)
        return round(number) if math.isfinite(number) else default
    text = str(value).strip().lower().replace(",", "").replace("$", "")
    match = re.search(r"-?\d+(?:\.\d+)?", text)
    if not match:
        return default
    try:
        number = float(match.group(0))
    except ValueError:
        return default
    tail = text[match.end() : match.end() + 2].strip()
    if tail.startswith("k"):
        number *= 1_000
    elif tail.startswith("m"):
        number *= 1_000_000
    if not math.isfinite(number):
        return default
    return round(number)


def as_float(value, default: float = 0.0) -> float:
    if value is None or isinstance(value, bool):
        return default
    if isinstance(value, (int, float)):
        number = float(value)
        return number if math.isfinite(number) else default
    text = str(value).strip().lower().replace(",", "")
    if not text:
        return default
    percent = text.endswith("%")
    match = re.search(r"-?\d+(?:\.\d+)?", text)
    if not match:
        return default
    try:
        number = float(match.group(0))
    except ValueError:
        return default
    if percent:
        number /= 100.0
    return number if math.isfinite(number) else default


def as_willingness_to_pay(value):
    """Parse a per-unit willingness to pay; None survives only for explicit null."""
    if value is None:
        return None
    if isinstance(value, bool):
        return 0.0
    if isinstance(value, (int, float)):
        number = float(value)
        if not math.isfinite(number):
            return 0.0
        return round(max(0.0, number), 2)
    text = str(value).strip().lower().replace(",", "")
    if text in ("", "null", "none", "n/a", "na", "free", "nothing", "no", "won't pay", "wont pay"):
        return 0.0
    if any(token in text for token in ("not pay", "won't", "will not", "no pay", "free", "zero")):
        return 0.0
    number = as_float(text, 0.0)
    return round(max(0.0, number), 2)
