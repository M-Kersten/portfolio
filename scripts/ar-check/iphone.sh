#!/bin/bash
# Opens the toy globe in Quick Look on a simulated iPhone and says whether it
# stays open. Runs on a Mac (GitHub's: .github/workflows/ar-check.yml).
set -uo pipefail
cd "$(dirname "$0")/../.."
W=$(mktemp -d)
show() { # a picture, small, into the log: IMG|name|line|data
  sips -Z 640 -s format jpeg -s formatOptions 45 "$1" --out "$W/s.jpg" > /dev/null 2>&1 && base64 -i "$W/s.jpg" | tr -d '\n' | fold -w 3000 | awk -v n="$2" '{print "IMG|" n "|" NR "|" $0}'
}
echo "== $(sw_vers -productVersion) $(xcodebuild -version | tr '\n' ' ')"
xcrun simctl list runtimes | grep iOS
echo "== variants"
python3 -m venv "$W/py" && "$W/py/bin/pip" install -q usd-core 2>&1 | tail -1; "$W/py/bin/python" scripts/ar-check/variants.py public/models/globe-ar.usdz scripts/ar-check/try 2>&1 | tail -3
FILES=$(ls public/models/globe-ar*.usdz scripts/ar-check/try/*.usdz 2> /dev/null)
echo "== Apple's own checker"
for f in $FILES; do echo "-- $f"; xcrun usdchecker --arkit "$f" 2>&1 | tail -5; done
echo "== RealityKit on the Mac"
xcrun swiftc -O scripts/ar-check/load.swift -o "$W/load" 2>&1 | grep -E "error|warning: unre" | head
for f in $FILES; do echo "-- $f"; "$W/load" "$f" 2>&1 | grep -E "^RK|rror|assert|atal" | cut -c1-300 | head -12; echo "exit ${PIPESTATUS[0]}"; done
echo "== the app"
A="$W/Viewer.app"; mkdir -p "$A"
xcrun -sdk iphonesimulator swiftc -parse-as-library -target "$(uname -m)-apple-ios17.0-simulator" scripts/ar-check/viewer.swift -o "$A/Viewer" 2>&1 | grep -E "error" | head
[ -f "$A/Viewer" ] || xcrun -sdk iphonesimulator swiftc -target "$(uname -m)-apple-ios17.0-simulator" scripts/ar-check/viewer.swift -o "$A/Viewer" 2>&1 | grep -E "error" | head
cat > "$A/Info.plist" <<'P'
<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd"><plist version="1.0"><dict><key>CFBundleExecutable</key><string>Viewer</string><key>CFBundleIdentifier</key><string>test.ar.viewer</string><key>CFBundleName</key><string>Viewer</string><key>CFBundlePackageType</key><string>APPL</string><key>CFBundleVersion</key><string>1</string><key>CFBundleShortVersionString</key><string>1</string><key>LSRequiresIPhoneOS</key><true/><key>MinimumOSVersion</key><string>17.0</string><key>UILaunchScreen</key><dict/><key>NSCameraUsageDescription</key><string>AR</string></dict></plist>
P
for f in $FILES; do cp "$f" "$A/"; done
codesign -s - -f "$A" 2>&1 | tail -1
ID=$(xcrun simctl list devices available -j | python3 -c "
import json,sys
d=json.load(sys.stdin)['devices']; o=[]
for r,l in d.items():
    if 'iOS' in r:
        v=tuple(int(x) for x in r.split('iOS-')[1].split('-'))
        o+=[(v,x['name'],x['udid']) for x in l if 'iPhone' in x['name'] and 'SE' not in x['name']]
o.sort(); print(o[-1][2], o[-1][1], o[-1][0], file=sys.stderr); print(o[-1][2])")
xcrun simctl boot "$ID"; xcrun simctl bootstatus "$ID" -b | tail -1
xcrun simctl install "$ID" "$A"
xcrun simctl privacy "$ID" grant camera test.ar.viewer 2> /dev/null
touch "$W/since"
for f in $FILES; do
  n=$(basename "$f" .usdz)
  echo "== Quick Look: $n"
  xcrun simctl launch --console-pty --terminate-running-process "$ID" test.ar.viewer "$n" > "$W/$n.log" 2>&1 &
  for at in 6 14 24; do
    sleep $((at == 6 ? 6 : at == 14 ? 8 : 10)); xcrun simctl io "$ID" screenshot "$W/$n-$at.png" > /dev/null 2>&1; show "$W/$n-$at.png" "iphone-$n-$at"
  done
  xcrun simctl terminate "$ID" test.ar.viewer 2> /dev/null; wait 2> /dev/null
  grep "^APP" "$W/$n.log" | cut -c1-200
done
echo "== crashes"
find ~/Library/Logs/DiagnosticReports "$HOME/Library/Developer/CoreSimulator/Devices/$ID/data/Library/Logs" -name "*.ips" -newer "$W/since" 2> /dev/null | while read -r c; do
  echo "-- $c"; python3 - "$c" <<'P'
import json,sys
s=open(sys.argv[1]).read(); h,b=s.split('\n',1); b=json.loads(b)
print(b.get('procName'),b.get('exception'),str(b.get('termination'))[:200]); print('asi',str(b.get('asi'))[:900])
im=b['usedImages']
for t in b['threads']:
    if t.get('triggered'):
        for f in t['frames'][:28]: print('   ',im[f['imageIndex']].get('name'),f.get('symbol','?')[:150],f.get('symbolLocation',''))
P
done
echo "== what the viewer said"
xcrun simctl spawn "$ID" log show --last 4m --style compact --predicate '(process CONTAINS[c] "AssetViewer" OR process CONTAINS[c] "QuickLook" OR process CONTAINS "Viewer" OR subsystem CONTAINS[c] "realitykit" OR subsystem CONTAINS[c] "arquicklook") AND (messageType == error OR messageType == fault)' 2> /dev/null | cut -c1-260 | sort -k5 | uniq -c -f4 | sort -rn | head -40
exit 0
