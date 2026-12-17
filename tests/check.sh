#!/bin/sh
# Comprueba que el analizador sigue entendiendo igual todos los mensajes guardados.
# Si cambias el analizador a propósito: node tests/show.js > tests/expected.txt
cd "$(dirname "$0")/.." && node tests/show.js > /tmp/entrenos-actual.txt && diff -u tests/expected.txt /tmp/entrenos-actual.txt && echo "OK: todos los mensajes se entienden igual"
