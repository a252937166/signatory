#!/usr/bin/env bash
# Builds liboqs 0.16.0 (the version qday-pqc-sdk links against) as a static library
# inside signer/.deps, and writes the pkg-config file liboqs-go expects.
#
# Nothing is installed outside this repository. Only ML-DSA is compiled in, and liboqs'
# own SHA-3 is used, so the resulting signer binary has no OpenSSL or dylib dependency.
#
# Needs: git, cmake, a C compiler. Usage: signer/scripts/build-liboqs.sh
set -euo pipefail

LIBOQS_TAG="0.16.0"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DEPS="$ROOT/.deps"
SRC="$DEPS/src/liboqs"
PREFIX="$DEPS/liboqs"

if [[ -f "$PREFIX/lib/liboqs.a" && -f "$DEPS/pkgconfig/liboqs-go.pc" ]]; then
  echo "liboqs $LIBOQS_TAG already built in $PREFIX"
  exit 0
fi

mkdir -p "$DEPS/src" "$DEPS/pkgconfig"
if [[ ! -d "$SRC/.git" ]]; then
  git clone --quiet --depth 1 --branch "$LIBOQS_TAG" https://github.com/open-quantum-safe/liboqs.git "$SRC"
fi

GENERATOR=()
if command -v ninja >/dev/null 2>&1; then GENERATOR=(-G Ninja); fi

cmake -S "$SRC" -B "$SRC/build" "${GENERATOR[@]}" \
  -DCMAKE_BUILD_TYPE=Release \
  -DBUILD_SHARED_LIBS=OFF \
  -DOQS_BUILD_ONLY_LIB=ON \
  -DOQS_USE_OPENSSL=OFF \
  -DOQS_MINIMAL_BUILD="SIG_ml_dsa_44;SIG_ml_dsa_65;SIG_ml_dsa_87" \
  -DCMAKE_INSTALL_PREFIX="$PREFIX" >/dev/null
cmake --build "$SRC/build" --parallel >/dev/null
cmake --install "$SRC/build" >/dev/null

cat > "$DEPS/pkgconfig/liboqs-go.pc" <<EOF
prefix=$PREFIX
Name: liboqs-go
Description: Go bindings for liboqs
Version: $LIBOQS_TAG
Cflags: -I\${prefix}/include
Libs: -L\${prefix}/lib -loqs
EOF

echo "liboqs $LIBOQS_TAG built in $PREFIX"
