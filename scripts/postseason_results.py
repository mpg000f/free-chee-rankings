"""Verified league postseason results, including games absent from Yahoo."""
import json
from pathlib import Path
RESULTS = Path(__file__).resolve().parent.parent / "yahoo_data/postseason_results.json"

def merge_verified_results(games, season):
    def key(game):
        return str(game["season"]), game["week"], frozenset((game["o1"], game["o2"]))
    merged = {key(game): game for game in games}
    if RESULTS.exists():
        for game in json.loads(RESULTS.read_text(encoding="utf-8")):
            if str(game["season"]) == str(season):
                merged[key(game)] = game
    return list(merged.values())
