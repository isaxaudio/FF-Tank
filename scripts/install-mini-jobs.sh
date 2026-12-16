#!/bin/sh
# Installs (or reinstalls) the four FF Tank jobs that run on this Mac mini, on the Claude subscription and local tokens:
#   com.fftank.score-leads   7:15 and 19:15  scripts/score-leads.mjs         (Claude Code scores held leads, writes pitches)
#   com.fftank.flex-refresh  02:30 nightly   scripts/flex-refresh.mjs --apply (Flex documents and clients, upsert only)
#   com.fftank.window-drafts 06:45 daily     scripts/draft-window-emails.mjs  (Claude Code drafts show-window emails)
#   com.fftank.lead-sweep    8:10, 12:10 and 16:10  scripts/sweep-leads.mjs   (website form leads from the Monday board and
#                            inquiries emailed to hello@ into deals, and replies checked, through Claude Code's connectors)
# Usage: sh scripts/install-mini-jobs.sh            (all four)
#        sh scripts/install-mini-jobs.sh lead-sweep (only the job named)
#        FF_TANK_HOME=<checkout with .env> sh scripts/install-mini-jobs.sh lead-sweep   (when run from a git worktree)
# Logs: ~/Library/Logs/ff-tank-score-leads.log, ~/Library/Logs/ff-tank-flex-refresh.out, ~/Library/Logs/ff-tank-lead-sweep.log
# Remove: launchctl bootout gui/$(id -u)/com.fftank.<name>  (score-leads, flex-refresh, window-drafts, lead-sweep)
set -eu
DIR="$(cd "$(dirname "$0")/.." && pwd)"
NODE_BIN="${NODE_BIN:-$(command -v node)}"
PATHS="$HOME/.local/bin:/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin"
mkdir -p "$HOME/Library/LaunchAgents" "$HOME/Library/Logs"
ONLY="${1:-}"
HOME_ENV=""; [ -n "${FF_TANK_HOME:-}" ] && HOME_ENV="<key>FF_TANK_HOME</key><string>$FF_TANK_HOME</string>"
install_job() { # label, times-xml, script args…
  LABEL="$1"; TIMES="$2"; shift 2
  [ -z "$ONLY" ] || [ "com.fftank.$ONLY" = "$LABEL" ] || return 0
  ARGS=""; for a in "$@"; do ARGS="$ARGS<string>$a</string>"; done
  PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
  cat > "$PLIST" <<PL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key><array><string>$NODE_BIN</string>$ARGS</array>
  <key>WorkingDirectory</key><string>$DIR</string>
  <key>EnvironmentVariables</key><dict><key>PATH</key><string>$PATHS</string>$HOME_ENV</dict>
  <key>StartCalendarInterval</key><array>$TIMES</array>
  <key>StandardOutPath</key><string>$HOME/Library/Logs/$LABEL.out</string>
  <key>StandardErrorPath</key><string>$HOME/Library/Logs/$LABEL.err</string>
</dict></plist>
PL
  launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
  launchctl bootstrap "gui/$(id -u)" "$PLIST"
  echo "installed $LABEL -> $PLIST"
}
at() { echo "<dict><key>Hour</key><integer>$1</integer><key>Minute</key><integer>$2</integer></dict>"; }
install_job com.fftank.score-leads "$(at 7 15)$(at 19 15)" "$DIR/scripts/score-leads.mjs"
install_job com.fftank.flex-refresh "$(at 2 30)" "$DIR/scripts/flex-refresh.mjs" "--apply"
install_job com.fftank.window-drafts "$(at 6 45)" "$DIR/scripts/draft-window-emails.mjs"
install_job com.fftank.lead-sweep "$(at 8 10)$(at 12 10)$(at 16 10)" "$DIR/scripts/sweep-leads.mjs"
