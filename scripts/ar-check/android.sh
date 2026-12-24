#!/bin/bash
# Opens the toy globe in Google's Scene Viewer on a simulated Android phone and
# says whether it stays open. Runs on Linux with KVM (GitHub's machines have it).
set -uo pipefail
cd "$(dirname "$0")/../.."
W=$(mktemp -d); export ANDROID_AVD_HOME="$W/avd"; mkdir -p "$ANDROID_AVD_HOME"
B="$ANDROID_HOME/cmdline-tools/latest/bin"; IMAGE="system-images;android-34;google_apis_playstore;x86_64"
SITE=https://portfolio.merijnkersten.nl
show() { convert "$1" -resize 360x -quality 45 "$W/s.jpg" 2> /dev/null && base64 -w0 "$W/s.jpg" | fold -w 3000 | awk -v n="$2" '{print "IMG|" n "|" NR "|" $0}'; }
echo 'KERNEL=="kvm", GROUP="kvm", MODE="0666", OPTIONS+="static_node=kvm"' | sudo tee /etc/udev/rules.d/99-kvm4all.rules > /dev/null
sudo udevadm control --reload-rules; sudo udevadm trigger --name-match=kvm
command -v convert > /dev/null || sudo apt-get install -y -qq imagemagick > /dev/null 2>&1
yes | "$B/sdkmanager" --licenses > /dev/null 2>&1; "$B/sdkmanager" emulator platform-tools "$IMAGE" > /dev/null 2>&1
echo no | "$B/avdmanager" create avd -n phone -k "$IMAGE" -d pixel_6 2>&1 | tail -1
printf 'hw.ramSize=4096\nhw.camera.back=virtualscene\nhw.gpu.enabled=yes\n' >> "$ANDROID_AVD_HOME/phone.avd/config.ini"
export PATH="$ANDROID_HOME/platform-tools:$PATH"
# (its key first: a phone that starts without one lets nobody in)
mkdir -p ~/.android; [ -f ~/.android/adbkey ] || adb keygen ~/.android/adbkey; export ADB_VENDOR_KEYS=~/.android/adbkey; adb start-server
adb() { timeout "${T:-60}" "$ANDROID_HOME/platform-tools/adb" "$@"; } # (and no waiting for ever)
"$ANDROID_HOME/emulator/emulator" -avd phone -no-window -no-audio -no-boot-anim -no-snapshot -gpu swiftshader_indirect -camera-back virtualscene > "$W/emu.log" 2>&1 &
T=300 adb wait-for-device shell 'while [ -z "$(getprop sys.boot_completed)" ]; do sleep 1; done'; sleep 8
adb shell settings put global window_animation_scale 0; adb shell input keyevent 82
echo "== Android $(adb shell getprop ro.build.version.release)"
gh release download -R google-ar/arcore-android-sdk -p '*x86_for_emulator.apk' -D "$W" 2>&1 | tail -1; ls "$W"/*.apk
T=180 adb install -r -g "$W"/*emulator.apk 2>&1 | tail -1
for p in com.google.ar.core com.google.android.googlequicksearchbox com.android.chrome; do echo "$p $(adb shell dumpsys package $p | grep -m1 versionName)"; adb shell pm grant $p android.permission.CAMERA 2> /dev/null; done
try() { # name, package, address
  echo "== Scene Viewer: $1"
  adb logcat -c; adb shell am start -W -a android.intent.action.VIEW -d "'$3'" -p "$2" 2>&1 | grep -E "Status|Activity|Error|Warning" | head -5
  for at in 5 13 25; do
    sleep $((at == 5 ? 5 : at == 13 ? 8 : 12)); echo "at $at s: $(adb shell dumpsys activity activities | grep -m1 -E 'topResumedActivity|mResumedActivity' | tr -s ' ' | cut -c1-150)"
    adb exec-out screencap -p > "$W/$1-$at.png"; show "$W/$1-$at.png" "android-$1-$at"
  done
  adb logcat -d | grep -E "FATAL|AndroidRuntime|Fatal signal|tombstone|beginning of crash|[Ss]cene_?[Vv]iewer|sceneviewer|[Gg]ltf|Filament|ArCore.*(rror|ail)" | cut -c1-240 | head -30
  adb shell input keyevent 3; sleep 1
}
F="$SITE/models/globe-ar.glb"
Q="title=Work%20in%20miniature&link=$SITE/ar"
try google-ar com.google.android.googlequicksearchbox "https://arvr.google.com/scene-viewer/1.0?file=$F&mode=ar_preferred&$Q"
try google-3d com.google.android.googlequicksearchbox "https://arvr.google.com/scene-viewer/1.0?file=$F&mode=3d_preferred&$Q"
try arcore-ar com.google.ar.core "https://arvr.google.com/scene-viewer/1.0?file=$F&mode=ar_preferred&$Q"
adb emu kill > /dev/null 2>&1
exit 0
