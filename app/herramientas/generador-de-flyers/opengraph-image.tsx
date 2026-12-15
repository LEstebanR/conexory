import { ImageResponse } from "next/og"
import fs from "fs"
import path from "path"

export const runtime = "nodejs"
export const alt = "Generador de flyers inmobiliarios gratis · Sin registro"
export const size = { width: 1200, height: 630 }
export const contentType = "image/png"

function loadFont(filename: string): Buffer {
  return fs.readFileSync(path.join(process.cwd(), "public/fonts", filename))
}

function marketingImage(filename: string): string {
  const data = fs.readFileSync(path.join(process.cwd(), "public/marketing", filename)).toString("base64")
  return `data:image/jpeg;base64,${data}`
}

const markBlack = `data:image/png;base64,${fs.readFileSync(
  path.join(process.cwd(), "public/mark-black.png")
).toString("base64")}`
const flyerBack = marketingImage("flyer-ficha.jpg")
const flyerFront = marketingImage("flyer-clasica.jpg")

// Sample flyers are 4:5, like the ones the tool downloads.
const FRONT_W = 384
const BACK_W = 336

export default async function Image() {
  const fonts = [
    { name: "Inter", data: loadFont("inter-bold.woff"), weight: 700 as const, style: "normal" as const },
    { name: "Inter", data: loadFont("inter-black.woff"), weight: 900 as const, style: "normal" as const },
  ]

  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        background: "#fff",
        display: "flex",
        fontFamily: "Inter",
        padding: "56px 0 56px 72px",
        alignItems: "center",
        overflow: "hidden",
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", flex: 1, paddingRight: 24 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 40 }}>
          <img src={markBlack} alt="" style={{ width: 36, height: 36 }} />
          <span style={{ color: "#000", fontWeight: 900, fontSize: 32, letterSpacing: -1 }}>Conexory</span>
        </div>

        <span style={{ color: "#000", fontWeight: 900, fontSize: 64, letterSpacing: -2.5, lineHeight: 1.02 }}>
          Generador de flyers inmobiliarios gratis
        </span>

        <span style={{ color: "#5e5e5e", fontWeight: 700, fontSize: 26, lineHeight: 1.4, marginTop: 24 }}>
          Listo para Instagram y WhatsApp en menos de un minuto.
        </span>

        <div style={{ display: "flex", gap: 12, marginTop: 40 }}>
          {["Sin registro", "Formato 4:5"].map((label) => (
            <div
              key={label}
              style={{
                display: "flex",
                background: "#000",
                borderRadius: 999,
                padding: "12px 26px",
              }}
            >
              <span style={{ color: "#fff", fontWeight: 900, fontSize: 22, letterSpacing: -0.4 }}>{label}</span>
            </div>
          ))}
        </div>
      </div>

      <div style={{ display: "flex", position: "relative", width: 520, height: 518, flexShrink: 0 }}>
        <img
          src={flyerBack}
          alt=""
          style={{
            position: "absolute",
            top: 54,
            left: 220,
            width: BACK_W,
            height: (BACK_W * 5) / 4,
            borderRadius: 18,
            border: "1px solid #e5e5e5",
            transform: "rotate(6deg)",
          }}
        />
        <img
          src={flyerFront}
          alt=""
          style={{
            position: "absolute",
            top: 18,
            left: 0,
            width: FRONT_W,
            height: (FRONT_W * 5) / 4,
            borderRadius: 18,
            border: "1px solid #e5e5e5",
            transform: "rotate(-3deg)",
          }}
        />
      </div>
    </div>,
    { ...size, fonts }
  )
}
