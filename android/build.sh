#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
APP_ROOT="$(cd "$ROOT/.." && pwd)"
SDK="${ANDROID_HOME:-/opt/android-sdk}"
BUILD_TOOLS="$SDK/build-tools/35.0.0"
PLATFORM="$SDK/platforms/android-35/android.jar"
OUT_DIR="$ROOT/build"
KEYSTORE="$ROOT/coindekho-release.jks"
APK_OUT="$APP_ROOT/public/downloads/CoinDekho.apk"

echo "[1/5] Preparing clean standalone build directory..."
rm -rf "$OUT_DIR"
mkdir -p "$OUT_DIR/gen" "$OUT_DIR/obj" "$OUT_DIR/dex" "$APP_ROOT/public/downloads" "$ROOT/assets"

echo "[2/5] Compiling resources + bundled assets with aapt2..."
"$BUILD_TOOLS/aapt2" compile --dir "$ROOT/res" -o "$OUT_DIR/res.zip"
"$BUILD_TOOLS/aapt2" link \
  -I "$PLATFORM" \
  --manifest "$ROOT/AndroidManifest.xml" \
  -A "$ROOT/assets" \
  -o "$OUT_DIR/unaligned.apk" \
  --java "$OUT_DIR/gen" \
  --auto-add-overlay \
  "$OUT_DIR/res.zip"

echo "[3/5] Compiling Java sources..."
javac -source 1.8 -target 1.8 \
  -Xlint:-options \
  -bootclasspath "$PLATFORM:$BUILD_TOOLS/core-lambda-stubs.jar" \
  -d "$OUT_DIR/obj" \
  $(find "$ROOT/src" "$OUT_DIR/gen" -name "*.java")

echo "[4/5] Converting bytecode to DEX with d8..."
"$BUILD_TOOLS/d8" --lib "$PLATFORM" --min-api 24 --output "$OUT_DIR/dex" $(find "$OUT_DIR/obj" -name "*.class")

echo "[5/5] Packaging, aligning, and signing CoinDekho.apk..."
cp "$OUT_DIR/unaligned.apk" "$OUT_DIR/with_dex.apk"
python3 -c "import zipfile; z=zipfile.ZipFile('$OUT_DIR/with_dex.apk','a'); z.write('$OUT_DIR/dex/classes.dex','classes.dex'); z.close()"
"$BUILD_TOOLS/zipalign" -f -p 4 "$OUT_DIR/with_dex.apk" "$OUT_DIR/aligned.apk"

if [ ! -f "$KEYSTORE" ]; then
  keytool -genkeypair -v -keystore "$KEYSTORE" -alias coindekho \
    -keyalg RSA -keysize 2048 -validity 10000 \
    -storepass coindekho2026 -keypass coindekho2026 \
    -dname "CN=CoinDekho, OU=Mobile, O=CoinDekho, L=Singapore, C=SG" >/dev/null 2>&1
fi

"$BUILD_TOOLS/apksigner" sign \
  --ks "$KEYSTORE" \
  --ks-key-alias coindekho \
  --ks-pass pass:coindekho2026 \
  --key-pass pass:coindekho2026 \
  --out "$APK_OUT" \
  "$OUT_DIR/aligned.apk"

"$BUILD_TOOLS/apksigner" verify --print-certs "$APK_OUT"
ls -lh "$APK_OUT"
sha256sum "$APK_OUT"
echo "SUCCESS: Built standalone signed APK at $APK_OUT"
