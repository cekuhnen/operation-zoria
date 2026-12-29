#!/bin/sh
# Download Copernicus GLO-90 tiles (about 2 to 5 MB each) into a folder.
# Usage: tools/fetch-tiles.sh <folder> <south> <north> <west> <east>   e.g. dem 67 69 10 17
# Squares with no tile are open sea; they get an empty .sea file so the converter knows.
dir=$1; mkdir -p "$dir"
one() {
  n=$1; [ -e "$dir/$n.tif" ] || [ -e "$dir/$n.sea" ] && return
  code=$(curl -s -m 50 -o "$dir/$n.part" -w '%{http_code}' "https://copernicus-dem-90m.s3.amazonaws.com/$n/$n.tif")
  case $code in
    200) mv "$dir/$n.part" "$dir/$n.tif" ;;
    404) rm -f "$dir/$n.part"; : > "$dir/$n.sea" ;;
    *) rm -f "$dir/$n.part"; echo "FAILED $n ($code)" ;;
  esac
}
for la in $(seq "$2" "$3"); do
  for lo in $(seq "$4" "$5"); do one "$(printf 'Copernicus_DSM_COG_30_N%02d_00_E%03d_00_DEM' "$la" "$lo")" & done
  wait
done
