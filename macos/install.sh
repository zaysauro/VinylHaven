#!/bin/bash
# Compila o Vinyl Haven para Mac com o Xcode, instala em Aplicativos, fixa no Dock e abre.
#
# Dentro do repositório:   bash macos/install.sh
# Sem o repositório:       curl -fsSL https://raw.githubusercontent.com/zaysauro/VinylHaven/<branch>/macos/install.sh | bash
set -euo pipefail

BRANCH="${VINYLHAVEN_BRANCH:-claude/relaxed-fermat-6b8blh}"
REPO="https://github.com/zaysauro/VinylHaven.git"
APP_NAME="Vinyl Haven.app"

say() { printf '\n\033[1;33m▸ %s\033[0m\n' "$1"; }
fail() { printf '\n\033[1;31m✗ %s\033[0m\n' "$1" >&2; exit 1; }

# 1. Xcode pronto?
if ! xcodebuild -version >/dev/null 2>&1; then
  if [ -d /Applications/Xcode.app ]; then
    fail "O Xcode está instalado mas não está selecionado ou a licença não foi aceita. Rode:
   sudo xcode-select -s /Applications/Xcode.app && sudo xcodebuild -license accept
e depois rode este script de novo."
  fi
  fail "Não encontrei o Xcode. Instale pela App Store e rode de novo."
fi

# 2. Código-fonte: o repositório onde o script está, ou uma cópia nova do GitHub
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
SCRIPT_DIR=""
if [ -n "${BASH_SOURCE[0]:-}" ] && [ -f "${BASH_SOURCE[0]}" ]; then
  SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
fi
if [ -n "$SCRIPT_DIR" ] && [ -f "$SCRIPT_DIR/VinylHaven.xcodeproj/project.pbxproj" ]; then
  ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
  say "Usando o projeto em $ROOT"
else
  say "Baixando o projeto do GitHub ($BRANCH)…"
  git clone --quiet --depth 1 --branch "$BRANCH" "$REPO" "$WORK/VinylHaven"
  ROOT="$WORK/VinylHaven"
fi

# 3. Compilar
say "Compilando com o Xcode (leva 1 ou 2 minutos)…"
xcodebuild -project "$ROOT/macos/VinylHaven.xcodeproj" -target VinylHaven \
  -configuration Release ONLY_ACTIVE_ARCH=YES \
  SYMROOT="$WORK/build" OBJROOT="$WORK/obj" \
  build -quiet
BUILT="$WORK/build/Release/$APP_NAME"
[ -f "$BUILT/Contents/Resources/www/index.html" ] || fail "A compilação terminou mas o app saiu incompleto."

# 4. Instalar em Aplicativos (ou ~/Aplicativos se não tiver permissão)
DEST_DIR="/Applications"
[ -w "$DEST_DIR" ] || { DEST_DIR="$HOME/Applications"; mkdir -p "$DEST_DIR"; }
DEST="$DEST_DIR/$APP_NAME"
osascript -e 'tell application "Vinyl Haven" to quit' >/dev/null 2>&1 || true
say "Instalando em $DEST"
rm -rf "$DEST"
ditto "$BUILT" "$DEST"
xattr -dr com.apple.quarantine "$DEST" 2>/dev/null || true

# 5. Fixar no Dock (só se ainda não estiver lá)
if defaults read com.apple.dock persistent-apps 2>/dev/null | grep -qE "Vinyl(%20| )Haven\.app"; then
  say "Já estava no Dock"
else
  say "Fixando no Dock"
  defaults write com.apple.dock persistent-apps -array-add \
    "<dict><key>tile-data</key><dict><key>file-data</key><dict><key>_CFURLString</key><string>$DEST</string><key>_CFURLStringType</key><integer>0</integer></dict></dict></dict>"
  killall Dock
fi

# 6. Abrir
open "$DEST"
printf '\n\033[1;32m✓ Vinyl Haven instalado e no Dock.\033[0m\n'
