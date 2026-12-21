#!/bin/sh
# Downloads the two thesauruses the setting map is built from (about 34 MB). They aren't stored in the repo.
set -e
cd "$(dirname "$0")/setting-map/sources"
mkdir -p wordnet moby
curl -fL -o en-word-2026.zip https://github.com/globalwordnet/english-wordnet/releases/download/2026-edition/english-wordnet-2026-json.zip
unzip -q -o en-word-2026.zip -d wordnet
curl -fL -o moby/mthesaur.txt https://mirrors.xmission.com/gutenberg/3/2/0/3202/files/mthesaur.txt
echo "Sources ready."
