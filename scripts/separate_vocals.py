import json
import os
import sys
from pathlib import Path


def emit(stage: str, progress: int, message: str, **extra):
    payload = {"stage": stage, "progress": progress, "message": message, **extra}
    print(json.dumps(payload, ensure_ascii=False), flush=True)


def main():
    if len(sys.argv) < 4:
        emit("error", 0, "Uso: separate_vocals.py <input_audio> <output_dir> <ffmpeg_dir>")
        sys.exit(1)

    input_audio = Path(sys.argv[1]).resolve()
    output_dir = Path(sys.argv[2]).resolve()
    ffmpeg_dir = Path(sys.argv[3]).resolve()

    if not input_audio.exists():
        emit("error", 0, f"No se encontró el audio de entrada: {input_audio}")
        sys.exit(1)

    output_dir.mkdir(parents=True, exist_ok=True)
    os.environ["PATH"] = str(ffmpeg_dir) + os.pathsep + os.environ.get("PATH", "")

    emit("loading_model", 10, "Cargando motor de separación vocal IA...")

    try:
        from audio_separator.separator import Separator
    except Exception as exc:
        emit("error", 0, f"No se pudo importar audio_separator: {exc}")
        sys.exit(1)

    model_dir = output_dir.parent.parent / "ai-models"
    model_dir.mkdir(parents=True, exist_ok=True)

    separator = Separator(
        output_dir=str(output_dir),
        output_format="MP3",
        model_file_dir=str(model_dir),
        log_level=30,
    )

    model_name = "UVR-MDX-NET-Inst_HQ_3.onnx"
    emit("loading_model", 25, f"Preparando modelo {model_name}...")
    separator.load_model(model_filename=model_name)

    emit("separating", 50, "Separando voz e instrumental con IA (CPU)...")
    output_files = separator.separate(str(input_audio))

    emit("finalizing", 90, "Organizando pistas generadas...")

    vocals_path = None
    inst_path = None

    for raw in output_files:
        p = Path(raw)
        if not p.is_absolute():
            p = output_dir / p
        lower = p.name.lower()
        if "vocal" in lower:
            vocals_path = p
        elif "instrumental" in lower or "inst" in lower or "no_vocals" in lower:
            inst_path = p

    if not vocals_path or not inst_path:
        # Fallback by scanning output_dir
        for p in output_dir.glob("*.mp3"):
            lower = p.name.lower()
            if "vocal" in lower and not vocals_path:
                vocals_path = p
            elif ("inst" in lower or "no_vocals" in lower) and not inst_path:
                inst_path = p

    if not vocals_path or not inst_path or not vocals_path.exists() or not inst_path.exists():
        emit("error", 0, f"No se encontraron ambos stems en {output_dir}")
        sys.exit(1)

    final_vocals = output_dir / "vocals.mp3"
    final_inst = output_dir / "instrumental.mp3"

    if vocals_path.resolve() != final_vocals.resolve():
        if final_vocals.exists():
            final_vocals.unlink()
        vocals_path.replace(final_vocals)

    if inst_path.resolve() != final_inst.resolve():
        if final_inst.exists():
            final_inst.unlink()
        inst_path.replace(final_inst)

    emit(
        "done",
        100,
        "Separación vocal completada",
        vocals=str(final_vocals),
        instrumental=str(final_inst),
    )


if __name__ == "__main__":
    main()
