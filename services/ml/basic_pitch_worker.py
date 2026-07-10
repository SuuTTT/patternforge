from __future__ import annotations

import argparse
import json
import os
from pathlib import Path


def midi_to_pitch(midi: int) -> str:
    names = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"]
    return f"{names[midi % 12]}{midi // 12 - 1}"


def events_to_notes(note_events: object, tempo_bpm: float) -> list[dict[str, object]]:
    notes: list[dict[str, object]] = []
    seconds_to_beats = tempo_bpm / 60.0
    for index, event in enumerate(note_events or []):
        values = list(event) if isinstance(event, (list, tuple)) else []
        if len(values) < 4:
            continue
        start_s = float(values[0])
        end_s = float(values[1])
        midi_pitch = int(values[2])
        amplitude = float(values[3])
        pitch_bends = values[4] if len(values) > 4 else None
        confidence = max(0.0, min(1.0, amplitude))
        note = {
            "id": f"bp-{index + 1}",
            "pitch": midi_to_pitch(midi_pitch),
            "startBeat": round(start_s * seconds_to_beats, 4),
            "durationBeats": round(max(0.01, end_s - start_s) * seconds_to_beats, 4),
            "velocity": round(confidence, 4),
            "confidence": round(confidence, 4),
        }
        if pitch_bends:
            note["pitchBends"] = [int(value) for value in pitch_bends]
        notes.append(note)
    return notes


def run(input_path: Path, midi_path: Path, notes_path: Path, tempo_bpm: float) -> None:
    os.environ["CUDA_VISIBLE_DEVICES"] = ""
    from basic_pitch.inference import predict

    _, midi_data, note_events = predict(str(input_path), midi_tempo=tempo_bpm)
    notes = events_to_notes(note_events, tempo_bpm)
    midi_path.parent.mkdir(parents=True, exist_ok=True)
    notes_path.parent.mkdir(parents=True, exist_ok=True)
    midi_data.write(str(midi_path))
    notes_path.write_text(
        json.dumps(
            {
                "notes": notes,
                "schema": "basic_pitch_0_4_0_note_events_start_end_midi_amplitude_pitch_bends",
                "confidence_note": "Basic Pitch returns amplitude/velocity, not calibrated confidence; confidence is clipped amplitude.",
            },
            indent=2,
            sort_keys=True,
        ),
        encoding="utf-8",
    )


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--input", type=Path)
    parser.add_argument("--midi", type=Path)
    parser.add_argument("--notes", type=Path)
    parser.add_argument("--tempo", type=float, default=120.0)
    args = parser.parse_args()
    os.environ["CUDA_VISIBLE_DEVICES"] = ""
    if args.check:
        import basic_pitch.inference  # noqa: F401
        print("basic-pitch-worker-ready")
        return 0
    if not args.input or not args.midi or not args.notes:
        parser.error("--input, --midi and --notes are required")
    run(args.input, args.midi, args.notes, args.tempo)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
