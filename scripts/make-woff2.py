from fontTools.ttLib import TTFont

for w in ("Bold", "ExtraBold"):
    f = TTFont(f"public/fonts/Humant-{w}.otf")
    f.flavor = "woff2"
    f.save(f"public/fonts/Humant-{w}.woff2")
    print(f"OK Humant-{w}.woff2")