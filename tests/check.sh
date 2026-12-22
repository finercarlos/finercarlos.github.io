#!/bin/sh
# Comprueba que el analizador sigue entendiendo igual todos los mensajes guardados.
# Si cambias el analizador a propósito: node tests/show.js > tests/expected.txt
cd "$(dirname "$0")/.." && tmp=$(mktemp) && trap 'rm -f "$tmp"' EXIT && node tests/show.js > "$tmp" && diff -u tests/expected.txt "$tmp" && echo "OK: todos los mensajes se entienden igual"
