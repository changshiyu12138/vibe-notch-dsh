#!/usr/bin/env bash
#
# Move Vibe Notch's DSH transcripts out of Claude Code's data directory.
#
# Older builds wrote to:
#   ~/.claude/projects/<project>/session-<id>.jsonl
#
# Current builds write to:
#   ~/.dsh/vibenotch/projects/<project>/session-<id>.jsonl
#
# Only `session-*` entries are moved. Claude Code's own transcripts use bare UUID
# filenames and are left untouched. Existing destination entries are never
# overwritten.
#
#   ./scripts/migrate-transcripts.sh --dry-run
#   ./scripts/migrate-transcripts.sh
#
set -euo pipefail

DRY_RUN=0
case "${1:-}" in
  --dry-run) DRY_RUN=1 ;;
  "" ) ;;
  -h|--help)
    sed -n '2,16p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'
    exit 0
    ;;
  *)
    echo "unknown option: $1 (try --help)" >&2
    exit 2
    ;;
esac

SRC="$HOME/.claude/projects"
DST="${VIBENOTCH_DATA_DIR:-$HOME/.dsh/vibenotch}/projects"

if [[ ! -d "$SRC" ]]; then
  echo "nothing to migrate: $SRC does not exist"
  exit 0
fi

echo "from: $SRC"
echo "to:   $DST"
[[ "$DRY_RUN" == "1" ]] && echo "(dry run — no files will be moved)"
echo

shopt -s nullglob
moved=0
skipped=0

for src_project in "$SRC"/*/; do
  project="$(basename "$src_project")"
  dst_project="$DST/$project"

  for entry in "$src_project"/session-*; do
    name="$(basename "$entry")"

    # DSH transcripts are session-*.jsonl files or session-* directories that
    # contain subagent transcripts. Anything else is not ours to move.
    if [[ -f "$entry" && "$name" == session-*.jsonl ]]; then
      :
    elif [[ -d "$entry" && "$name" == session-* ]]; then
      :
    else
      continue
    fi

    if [[ -e "$dst_project/$name" ]]; then
      echo "skip (destination exists): $project/$name"
      skipped=$((skipped + 1))
      continue
    fi

    if [[ "$DRY_RUN" == "1" ]]; then
      echo "would move: $project/$name"
    else
      mkdir -p "$dst_project"
      mv "$entry" "$dst_project/$name"
      echo "moved: $project/$name"
    fi
    moved=$((moved + 1))
  done
done

echo
if [[ "$DRY_RUN" == "1" ]]; then
  echo "would move $moved entr$([[ "$moved" == "1" ]] && echo y || echo ies); skipped $skipped"
else
  echo "moved $moved entr$([[ "$moved" == "1" ]] && echo y || echo ies); skipped $skipped"
fi
