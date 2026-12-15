import * as PIXI from "pixi.js";
import { hexToInt } from "@studio/core/math";
import type {
  KineticHeadlineObj,
  KineticUnit,
  SceneMarker,
  SublineGroupObj,
} from "@studio/types";

export function createKineticHeadline(marker: SceneMarker): KineticHeadlineObj {
  const container = new PIXI.Container();
  const content = marker.content;
  const lines = String(content.headline || "MOTION").split("|");
  const highlightSet = new Set(
    (content.highlightWords || []).map((w: string) => w.trim().toUpperCase())
  );

  const textColorInt = hexToInt(content.textColor || "#FFFFFF");
  const accentColorInt = hexToInt(content.accentColor || "#FF4D2E");
  const splitMode = content.splitMode === "chars" ? "chars" : "words";
  const baseFontSize =
    marker.type === "product-showcase"
      ? lines.length >= 3
        ? 78
        : 86
      : lines.length >= 3
        ? 102
        : 114;
  const lineHeight = baseFontSize * 1.14;
  const totalHeight = lines.length * lineHeight;
  const units: KineticUnit[] = [];

  lines.forEach((lineText: string, lineIdx: number) => {
    const lineContainer = new PIXI.Container();
    lineContainer.y = -totalHeight / 2 + lineIdx * lineHeight + lineHeight / 2;

    const maskGraphic = new PIXI.Graphics();
    maskGraphic
      .rect(-520, -lineHeight * 0.65, 1040, lineHeight * 1.3)
      .fill({ color: 0xffffff, alpha: 1 });
    lineContainer.addChild(maskGraphic);

    const innerLine = new PIXI.Container();
    if (content.kineticStyle === "mask-reveal") {
      innerLine.mask = maskGraphic;
    } else {
      maskGraphic.visible = false;
    }
    lineContainer.addChild(innerLine);

    const tokens = lineText.trim().split(/\s+/).filter(Boolean);
    let cursorX = 0;

    tokens.forEach((word: string, wIdx: number) => {
      const cleanWord = word
        .replace(/[^A-Z0-9ÁÉÍÓÚÜÑ$%-]/gi, "")
        .toUpperCase();
      const isHighlighted =
        highlightSet.has(cleanWord) || highlightSet.has(word.toUpperCase());
      const fillCol = isHighlighted ? accentColorInt : textColorInt;

      if (splitMode === "chars") {
        for (let c = 0; c < word.length; c++) {
          const chText = new PIXI.Text({
            text: word[c],
            style: new PIXI.TextStyle({
              fontFamily: "Outfit, sans-serif",
              fontSize: baseFontSize,
              fontWeight: "800",
              fill: fillCol,
              dropShadow: {
                alpha: 0.45,
                angle: Math.PI / 3,
                blur: 16,
                color: isHighlighted ? accentColorInt : 0x000000,
                distance: 8,
              },
            }),
          });
          chText.anchor.set(0.5);
          const pulseWrap = new PIXI.Container();
          if (isHighlighted) {
            pulseWrap.scale.set(1.08);
          }
          pulseWrap.addChild(chText);

          const unitWrap = new PIXI.Container();
          unitWrap.addChild(pulseWrap);
          unitWrap.x = cursorX + chText.width / 2;
          cursorX += chText.width + 2;
          innerLine.addChild(unitWrap);
          units.push({ node: unitWrap, pulseNode: pulseWrap, isHighlighted });
        }
        if (wIdx < tokens.length - 1) cursorX += baseFontSize * 0.32;
      } else {
        const wordText = new PIXI.Text({
          text: word,
          style: new PIXI.TextStyle({
            fontFamily: "Outfit, sans-serif",
            fontSize: baseFontSize,
            fontWeight: "800",
            fill: fillCol,
            letterSpacing: 1,
            dropShadow: {
              alpha: 0.5,
              angle: Math.PI / 3,
              blur: 18,
              color: isHighlighted ? accentColorInt : 0x000000,
              distance: 8,
            },
          }),
        });
        wordText.anchor.set(0.5);
        const pulseWrap = new PIXI.Container();
        if (isHighlighted) {
          pulseWrap.scale.set(1.08);
        }
        const highlightStyle = content.highlightStyle || "pill";
        if (isHighlighted && marker.type !== "portal-climax" && highlightStyle !== "plain") {
          const deco = new PIXI.Graphics();
          if (highlightStyle === "underline") {
            deco
              .roundRect(
                -wordText.width / 2 - 4,
                baseFontSize * 0.44,
                wordText.width + 8,
                10,
                5
              )
              .fill({ color: accentColorInt, alpha: 0.95 });
          } else if (highlightStyle === "solid") {
            deco
              .roundRect(
                -wordText.width / 2 - 20,
                -baseFontSize * 0.56,
                wordText.width + 40,
                baseFontSize * 1.12,
                12
              )
              .fill({ color: accentColorInt, alpha: 0.96 });
            wordText.style.fill = 0xffffff;
            wordText.style.dropShadow = false;
          } else {
            deco
              .roundRect(
                -wordText.width / 2 - 18,
                -baseFontSize * 0.56,
                wordText.width + 36,
                baseFontSize * 1.12,
                14
              )
              .fill({ color: 0x070910, alpha: 0.68 })
              .fill({ color: accentColorInt, alpha: 0.16 })
              .stroke({ color: accentColorInt, width: 2.5, alpha: 0.85 });
          }
          pulseWrap.addChild(deco);
        }
        pulseWrap.addChild(wordText);

        const wordWrap = new PIXI.Container();
        wordWrap.addChild(pulseWrap);
        wordWrap.x = cursorX + wordText.width / 2;
        cursorX += wordText.width + baseFontSize * 0.32;
        innerLine.addChild(wordWrap);
        units.push({ node: wordWrap, pulseNode: pulseWrap, isHighlighted });
      }
    });

    const totalLineWidth = Math.max(
      0,
      cursorX - (splitMode === "words" ? baseFontSize * 0.32 : 0)
    );
    innerLine.x = -totalLineWidth / 2;
    container.addChild(lineContainer);
  });

  return { container, units };
}

export function createSublineGroup(marker: SceneMarker): SublineGroupObj {
  const container = new PIXI.Container();
  const content = marker.content;
  const items = String(content.subline || "")
    .split(",")
    .map((s: string) => s.trim())
    .filter(Boolean);
  const accentColorInt = hexToInt(content.accentColor || "#FF4D2E");
  const textColorInt = hexToInt(content.textColor || "#FFFFFF");
  const nodes: PIXI.Container[] = [];

  items.forEach((label: string, idx: number) => {
    const row = new PIXI.Container();
    const isPrimaryCta = marker.type === "cta-closer" && idx === 0;
    const text = new PIXI.Text({
      text: label,
      style: new PIXI.TextStyle({
        fontFamily: "Plus Jakarta Sans, sans-serif",
        fontSize: marker.type === "cta-closer" ? 38 : 34,
        fontWeight: "700",
        fill: isPrimaryCta ? 0xffffff : textColorInt,
        letterSpacing: 2.5,
      }),
    });
    text.anchor.set(0.5);

    const bg = new PIXI.Graphics();
    const padX = 34;
    const boxW = Math.max(320, text.width + padX * 2);
    const boxH = 70;
    if (isPrimaryCta) {
      bg.roundRect(-boxW / 2, -boxH / 2, boxW, boxH, 16).fill({
        color: accentColorInt,
        alpha: 1,
      });
    } else {
      bg.roundRect(-boxW / 2, -boxH / 2, boxW, boxH, 14)
        .fill({ color: textColorInt, alpha: 0.08 })
        .stroke({ color: accentColorInt, width: 2, alpha: 0.65 });
    }

    row.addChild(bg);
    row.addChild(text);
    row.y = idx * 88;
    container.addChild(row);
    nodes.push(row);
  });

  return { container, nodes };
}
