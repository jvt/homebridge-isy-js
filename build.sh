set -e
if ! command -v tsc > /dev/null; then
  echo "TypeScript is missing. Run npm install with dev dependencies to build homebridge-isy-plus." >&2
  exit 1
fi
rm -rf dist
tsc
