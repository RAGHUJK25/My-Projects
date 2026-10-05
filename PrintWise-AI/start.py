#!/usr/bin/env python3
"""
PrintWise AI - Unified Launcher
Runs both FastAPI backend and serves frontend on single port
"""
import os
import sys
import subprocess
import time
import webbrowser
from pathlib import Path

BASE_DIR = Path(__file__).parent
AI_SERVICE_DIR = BASE_DIR / "ai-service"
FRONTEND_DIR = BASE_DIR / "frontend"

def run_backend():
    """Start FastAPI backend with frontend static files mounted"""
    os.chdir(AI_SERVICE_DIR)
    venv_python = AI_SERVICE_DIR / "venv" / "Scripts" / "python.exe"
    
    # Run uvicorn with the app that serves frontend
    cmd = [
        str(venv_python), "-m", "uvicorn",
        "main:app",
        "--host", "0.0.0.0",
        "--port", "8003",
        "--reload"
    ]
    return subprocess.Popen(cmd)

def wait_for_server(url, timeout=30):
    """Wait for server to be ready"""
    import urllib.request
    start = time.time()
    while time.time() - start < timeout:
        try:
            urllib.request.urlopen(url, timeout=2)
            return True
        except:
            time.sleep(0.5)
    return False

def main():
    print("=" * 50)
    print("PrintWise AI - Starting...")
    print("=" * 50)
    
    # Start backend
    print("\n[1/2] Starting FastAPI backend on port 8003...")
    backend_proc = run_backend()
    
    # Wait for server
    if wait_for_server("http://127.0.0.1:8003/"):
        print("      Backend ready!")
    else:
        print("      Backend failed to start")
        backend_proc.terminate()
        return 1
    
    # Open browser
    print("\n[2/2] Opening frontend...")
    webbrowser.open("http://127.0.0.1:8003")
    
    print("\n" + "=" * 50)
    print("PrintWise AI is running!")
    print("Frontend: http://127.0.0.1:8003")
    print("API Docs: http://127.0.0.1:8003/docs")
    print("Press Ctrl+C to stop")
    print("=" * 50 + "\n")
    
    try:
        backend_proc.wait()
    except KeyboardInterrupt:
        print("\nShutting down...")
        backend_proc.terminate()
    
    return 0

if __name__ == "__main__":
    sys.exit(main())