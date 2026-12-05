#!/bin/bash
set -e

echo "=== Setting up 3D Home Workspace & SketchUp 2027 MCP (macOS) ==="

# 1. Resolve current project directory (place your floor-plan PDF inside this folder)
PROJECT_DIR="$(cd "$(dirname "$0")" && pwd)"
PDF_NAME="${1:-floorplan.pdf}"

if [ -f "$PROJECT_DIR/$PDF_NAME" ]; then
  echo "Floor plan PDF found in $PROJECT_DIR/$PDF_NAME"
else
  echo "Tip: Copy your floor-plan PDF into $PROJECT_DIR/ before scanning to avoid macOS TCC permission blocks."
fi

# 2. Install SketchUp MCP Ruby plugin into SketchUp 2027 Plugins folder
PLUGIN_DIR="$HOME/Library/Application Support/SketchUp 2027/SketchUp/Plugins"
mkdir -p "$PLUGIN_DIR"
TMP_DIR=$(mktemp -d)
curl -fsSL -o "$TMP_DIR/sketchup-mcp.zip" "https://github.com/mhyrr/sketchup-mcp/archive/refs/heads/main.zip"
unzip -qo "$TMP_DIR/sketchup-mcp.zip" -d "$TMP_DIR"
rm -rf "$PLUGIN_DIR/su_mcp" "$PLUGIN_DIR/su_mcp.rb"
cp "$TMP_DIR/sketchup-mcp-main/su_mcp/su_mcp.rb" "$PLUGIN_DIR/su_mcp.rb"
cp -R "$TMP_DIR/sketchup-mcp-main/su_mcp/su_mcp" "$PLUGIN_DIR/su_mcp"
rm -rf "$TMP_DIR"
echo "Installed SketchUp MCP plugin to $PLUGIN_DIR"
echo "Note: Apply the non-blocking IO.select + read_nonblock patch from .agent/skills/floorplan-pdf-to-3d-web-viewer/references/sketchup_mcp_setup.md so SketchUp never blocks idle client connections."

# 3. Locate or install uvx so GUI apps (Antigravity, Cursor, Claude Code) can resolve it
UVX_PATH=$(command -v uvx || true)
if [ -z "$UVX_PATH" ]; then
  if [ -x "/opt/homebrew/bin/uvx" ]; then
    UVX_PATH="/opt/homebrew/bin/uvx"
  elif [ -x "/usr/local/bin/uvx" ]; then
    UVX_PATH="/usr/local/bin/uvx"
  elif [ -x "$HOME/.local/bin/uvx" ]; then
    UVX_PATH="$HOME/.local/bin/uvx"
  elif command -v brew >/dev/null 2>&1; then
    echo "Installing uv via Homebrew..."
    brew install uv
    UVX_PATH=$(command -v uvx)
  else
    echo "Installing uv via official installer..."
    curl -LsSf https://astral.sh/uv/install.sh | sh
    UVX_PATH="$HOME/.local/bin/uvx"
  fi
fi
echo "Using uvx at: $UVX_PATH"

# 4. Register pinned sketchup MCP server in Antigravity and Cursor configs
python3 - "$UVX_PATH" << 'EOF'
import json, os, sys

uvx_path = sys.argv[1]
configs = [
    os.path.expanduser("~/.gemini/config/mcp_config.json"),
    os.path.expanduser("~/.cursor/mcp.json"),
]

for cfg_path in configs:
    os.makedirs(os.path.dirname(cfg_path), exist_ok=True)
    data = {}
    if os.path.exists(cfg_path):
        try:
            with open(cfg_path, "r") as f:
                data = json.load(f)
        except Exception:
            data = {}
    data.setdefault("mcpServers", {})["sketchup"] = {
        "command": uvx_path,
        "args": ["--python", "3.12", "--with", "mcp==1.9.4", "--with", "pydantic<2.12", "sketchup-mcp"]
    }
    with open(cfg_path, "w") as f:
        json.dump(data, f, indent=2)
    print(f"Configured MCP server in {cfg_path}")
EOF

echo ""
echo "=== Setup Complete! ==="
echo "1. Open SketchUp 2027, choose 'Architectural - Inches', and click Extensions > SketchupMCP > Start Server."
echo "2. Open your AI IDE (Antigravity, Cursor, Claude Code, Codex, or Windsurf) in: $PROJECT_DIR"
echo "3. Reference .agent/skills/floorplan-pdf-to-3d-web-viewer/SKILL.md and paste the prompt from $PROJECT_DIR/ANTIGRAVITY_PROMPT.txt"
