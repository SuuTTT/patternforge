#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
CUDA_VISIBLE_DEVICES= /usr/local/bin/uv venv --python /usr/bin/python3.10 services/ml/.venv-basic-pitch
CUDA_VISIBLE_DEVICES= /usr/local/bin/uv pip install --python services/ml/.venv-basic-pitch/bin/python -r services/ml/requirements-basic-pitch.txt
