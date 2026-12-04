#!/bin/bash
# Double-click this to rebuild Afterglow from the code in this folder and replace
# the copy in /Applications. The previous copy is kept in ~/Desktop/_archive.
cd "$(dirname "$0")" || exit 1
# Terminal opened from Finder may not have your shell's PATH (Homebrew, nvm).
for dir in /opt/homebrew/bin /usr/local/bin "$HOME/.nvm/versions/node"/*/bin; do
  [ -d "$dir" ] && PATH="$dir:$PATH"
done
export PATH
set -e
echo "Afterglow updater: building from $(pwd)"
if pgrep -x "Afterglow" >/dev/null 2>&1; then
  echo "Closing Afterglow..."
  osascript -e 'tell application "Afterglow" to quit' >/dev/null 2>&1 || true
  sleep 2
fi
mkdir -p "$HOME/Desktop/_archive"
if [ -d "/Applications/Afterglow.app" ]; then
  rm -rf "$HOME/Desktop/_archive/Afterglow-previous.app"
  cp -R "/Applications/Afterglow.app" "$HOME/Desktop/_archive/Afterglow-previous.app"
  echo "Saved the old app to ~/Desktop/_archive/Afterglow-previous.app"
fi
bash make-app.sh
echo ""
echo "Opening Afterglow..."
open -a Afterglow
echo "Updated at $(date '+%H:%M:%S'). You can close this window."
