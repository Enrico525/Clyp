"""Ponto de entrada do backend (dev e executável PyInstaller)."""

import argparse

import uvicorn

from app.core.config import settings
from app.main import app

if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--port", type=int, default=settings.port)
    args = p.parse_args()
    settings.port = args.port
    uvicorn.run(app, host=settings.host, port=args.port, log_config=None)
