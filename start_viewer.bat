@echo off
title GateForge 3D — Parametric Metal Gate Viewer
cd /d "%~dp0"
echo Starting local server on http://localhost:8765 ...
start "" "http://localhost:8765"
py -m http.server 8765
