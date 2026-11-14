const TTMLParser = (() => {
  const SKIPPED_ROLES = new Set(["x-translation", "x-roman", "x-bg"]);

  function decodeXmlEntities(str) {
    if (!str || !str.includes("&")) return str;
    return str
      .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
      .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
      .replace(/&apos;/g, "'")
      .replace(/&quot;/g, '"')
      .replace(/&gt;/g, ">")
      .replace(/&lt;/g, "<")
      .replace(/&amp;/g, "&");
  }

  function parseTimestampMs(raw) {
    if (typeof raw !== "string") return null;
    const value = raw.trim();
    if (!value) return null;

    if (value.endsWith("ms")) {
      const ms = parseFloat(value.slice(0, -2));
      return Number.isFinite(ms) && ms >= 0 ? Math.round(ms) : null;
    }

    if (value.endsWith("s")) {
      const sec = parseFloat(value.slice(0, -1));
      return Number.isFinite(sec) && sec >= 0 ? Math.round(sec * 1000) : null;
    }

    if (value.includes(":")) {
      const parts = value.split(":");
      let hours = 0;
      let minutes = 0;
      let seconds = 0;

      if (parts.length === 3) {
        hours = parseFloat(parts[0]);
        minutes = parseFloat(parts[1]);
        seconds = parseFloat(parts[2].replace(":", "."));
      } else if (parts.length === 2) {
        minutes = parseFloat(parts[0]);
        seconds = parseFloat(parts[1].replace(":", "."));
      } else {
        return null;
      }

      if (!Number.isFinite(hours) || !Number.isFinite(minutes) || !Number.isFinite(seconds)) {
        return null;
      }
      const ms = (hours * 3600 + minutes * 60 + seconds) * 1000;
      return Number.isFinite(ms) && ms >= 0 ? Math.round(ms) : null;
    }

    const numeric = parseFloat(value);
    return Number.isFinite(numeric) && numeric >= 0 ? Math.round(numeric * 1000) : null;
  }

  function parseAttrs(attrString) {
    const attrs = {};
    if (!attrString) return attrs;
    const attrRegex = /([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
    let match;
    while ((match = attrRegex.exec(attrString)) !== null) {
      attrs[match[1]] = decodeXmlEntities(match[2] ?? match[3] ?? "");
    }
    return attrs;
  }

  // Pure-JS XML tree fallback so Node verification works cleanly without DOMParser.
  function parseXmlFallback(xml) {
    const root = { type: "element", tag: "__root__", attrs: {}, children: [] };
    const stack = [root];
    const tokenRegex = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[([\s\S]*?)\]\]>|<\/([^\s>]+)[^>]*>|<([^\s/>]+)((?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
    let match;

    while ((match = tokenRegex.exec(xml)) !== null) {
      const parent = stack[stack.length - 1];
      if (match[1] !== undefined) {
        parent.children.push({ type: "text", text: match[1] });
      } else if (match[2] !== undefined) {
        const closeTag = match[2].toLowerCase();
        for (let i = stack.length - 1; i >= 1; i--) {
          if (stack[i].tag === closeTag) {
            stack.length = i;
            break;
          }
        }
      } else if (match[3] !== undefined) {
        const tag = match[3].toLowerCase();
        const node = {
          type: "element",
          tag,
          attrs: parseAttrs(match[4]),
          children: [],
        };
        parent.children.push(node);
        if (!match[5]) {
          stack.push(node);
        }
      } else if (match[6] !== undefined) {
        parent.children.push({ type: "text", text: decodeXmlEntities(match[6]) });
      }
    }

    return root;
  }

  function domNodeToLightTree(domNode) {
    if (!domNode) return null;
    if (domNode.nodeType === 3 || domNode.nodeType === 4) {
      return { type: "text", text: domNode.nodeValue || "" };
    }
    if (domNode.nodeType !== 1) return null;

    const attrs = {};
    if (domNode.attributes) {
      for (let i = 0; i < domNode.attributes.length; i++) {
        const attr = domNode.attributes[i];
        attrs[attr.name] = attr.value;
      }
    }

    const children = [];
    for (let i = 0; i < domNode.childNodes.length; i++) {
      const converted = domNodeToLightTree(domNode.childNodes[i]);
      if (converted) children.push(converted);
    }

    return {
      type: "element",
      tag: (domNode.localName || domNode.tagName || "").toLowerCase().replace(/^.*:/, ""),
      attrs,
      children,
    };
  }

  function parseXmlTree(xml) {
    if (typeof DOMParser !== "undefined") {
      try {
        const doc = new DOMParser().parseFromString(xml, "application/xml");
        const parserError = doc?.getElementsByTagName?.("parsererror");
        if (doc?.documentElement && (!parserError || parserError.length === 0)) {
          return domNodeToLightTree(doc.documentElement);
        }
      } catch (_) {}
    }
    return parseXmlFallback(xml);
  }

  function getAttr(attrs, names) {
    for (const name of names) {
      if (attrs[name] !== undefined) return attrs[name];
    }
    for (const key of Object.keys(attrs)) {
      const short = key.includes(":") ? key.split(":").pop() : key;
      if (names.includes(short)) return attrs[key];
    }
    return undefined;
  }

  function getRole(node) {
    const role = getAttr(node.attrs, ["ttm:role", "role"]);
    return typeof role === "string" ? role.trim().toLowerCase() : "";
  }

  function isSkippedNode(node) {
    return node.type === "element" && SKIPPED_ROLES.has(getRole(node));
  }

  function collectElementsByTag(node, tagName, out = []) {
    if (!node || node.type !== "element") return out;
    if (node.tag === tagName || node.tag.endsWith(`:${tagName}`)) {
      out.push(node);
    }
    for (const child of node.children) {
      collectElementsByTag(child, tagName, out);
    }
    return out;
  }

  function extractPlainNodeText(node) {
    if (!node) return "";
    if (node.type === "text") return node.text || "";
    if (isSkippedNode(node)) return "";
    let out = "";
    for (const child of node.children) {
      out += extractPlainNodeText(child);
    }
    return out;
  }

  function hasTimedSpanChild(node) {
    for (const child of node.children) {
      if (child.type !== "element" || isSkippedNode(child)) continue;
      if ((child.tag === "span" || child.tag.endsWith(":span")) && getAttr(child.attrs, ["begin"]) !== undefined) {
        return true;
      }
      if (hasTimedSpanChild(child)) return true;
    }
    return false;
  }

  function parse(ttmlText, durationMs = 0) {
    if (typeof ttmlText !== "string" || !ttmlText.trim()) return null;

    const root = parseXmlTree(ttmlText);
    if (!root) return null;

    const paragraphs = collectElementsByTag(root, "p");
    if (!paragraphs.length) return null;

    const rawLines = [];

    for (const pNode of paragraphs) {
      const tokens = [];
      let hasTimedWords = false;

      const walk = (node) => {
        for (let i = 0; i < node.children.length; i++) {
          const child = node.children[i];
          if (child.type === "text") {
            const rawText = child.text || "";
            if (!rawText) continue;

            if (/^\s+$/.test(rawText)) {
              // Drop XML pretty-print indentation containing newlines; preserve horizontal word spaces.
              if (!/[\r\n]/.test(rawText) && tokens.length > 0) {
                const hasMoreContent = node.children.slice(i + 1).some((sibling) => {
                  if (sibling.type === "text") return /\S/.test(sibling.text || "");
                  return !isSkippedNode(sibling) && extractPlainNodeText(sibling).trim().length > 0;
                });
                if (hasMoreContent && !/\s$/.test(tokens[tokens.length - 1].word)) {
                  tokens[tokens.length - 1].word += " ";
                }
              }
              continue;
            }

            const cleaned = rawText.replace(/[\r\n\t]+/g, " ");
            if (tokens.length > 0 && !/^\s/.test(cleaned) && !/\s$/.test(tokens[tokens.length - 1].word)) {
              tokens[tokens.length - 1].word += cleaned;
            } else {
              tokens.push({ word: cleaned, startTime: null, endTime: null });
            }
            continue;
          }

          if (child.type !== "element" || isSkippedNode(child)) continue;

          if (child.tag === "br" || child.tag.endsWith(":br")) {
            if (tokens.length > 0 && !/\s$/.test(tokens[tokens.length - 1].word)) {
              tokens[tokens.length - 1].word += " ";
            }
            continue;
          }

          const spanBegin = parseTimestampMs(getAttr(child.attrs, ["begin"]));
          const spanEnd = parseTimestampMs(getAttr(child.attrs, ["end"]));
          const spanDur = parseTimestampMs(getAttr(child.attrs, ["dur"]));

          if ((child.tag === "span" || child.tag.endsWith(":span")) && hasTimedSpanChild(child)) {
            walk(child);
            continue;
          }

          if (spanBegin !== null) {
            const spanText = extractPlainNodeText(child).replace(/[\r\n\t]+/g, " ");
            if (!spanText) continue;
            hasTimedWords = true;
            const resolvedEnd = spanEnd !== null ? spanEnd : spanDur !== null ? spanBegin + spanDur : null;
            tokens.push({
              word: spanText,
              startTime: spanBegin,
              endTime: resolvedEnd !== null && resolvedEnd >= spanBegin ? resolvedEnd : null,
            });
            continue;
          }

          walk(child);
        }
      };

      walk(pNode);

      const lineText = tokens
        .map((t) => t.word)
        .join("")
        .replace(/\s+/g, " ")
        .trim();

      if (!lineText) continue;

      let lineStart = parseTimestampMs(getAttr(pNode.attrs, ["begin"]));
      let lineEnd = parseTimestampMs(getAttr(pNode.attrs, ["end"]));
      const lineDur = parseTimestampMs(getAttr(pNode.attrs, ["dur"]));

      if (lineStart === null) {
        const firstTimed = tokens.find((t) => typeof t.startTime === "number");
        lineStart = firstTimed ? firstTimed.startTime : null;
      }
      if (lineStart === null) continue;

      if (lineEnd === null && lineDur !== null) {
        lineEnd = lineStart + lineDur;
      }

      rawLines.push({
        lineText,
        lineStart,
        lineEnd,
        tokens,
        hasTimedWords,
      });
    }

    if (!rawLines.length) return null;

    rawLines.sort((a, b) => a.lineStart - b.lineStart);

    const hasAnyWordSync = rawLines.some((line) => line.hasTimedWords);
    const synced = [];
    const karaoke = hasAnyWordSync ? [] : null;
    const unsynced = [];

    for (let i = 0; i < rawLines.length; i++) {
      const line = rawLines[i];
      const nextLineStart = rawLines[i + 1]?.lineStart;
      const maxTokenEnd = line.tokens.reduce(
        (maxEnd, token) => Math.max(maxEnd, token.endTime ?? token.startTime ?? line.lineStart),
        line.lineStart
      );

      let resolvedEnd = line.lineEnd;
      if (resolvedEnd === null || resolvedEnd < line.lineStart) {
        if (maxTokenEnd > line.lineStart) {
          resolvedEnd = maxTokenEnd;
        } else if (typeof nextLineStart === "number" && nextLineStart > line.lineStart) {
          resolvedEnd = nextLineStart;
        } else if (durationMs > line.lineStart) {
          resolvedEnd = durationMs;
        } else {
          resolvedEnd = line.lineStart + 4000;
        }
      }

      let normalizedWords = null;
      if (hasAnyWordSync) {
        const timedTokens = line.tokens.filter((t) => typeof t.startTime === "number");
        if (timedTokens.length > 0) {
          // Trim trailing whitespace on final word so display matches lineText cleanly.
          const cloned = line.tokens.map((t) => ({ ...t }));
          if (cloned.length > 0) {
            cloned[0].word = cloned[0].word.replace(/^\s+/, "");
            cloned[cloned.length - 1].word = cloned[cloned.length - 1].word.replace(/\s+$/, "");
          }

          normalizedWords = [];
          for (let w = 0; w < cloned.length; w++) {
            const token = cloned[w];
            if (!token.word) continue;
            const prevEnd = normalizedWords.length > 0 ? normalizedWords[normalizedWords.length - 1].endTime : line.lineStart;
            const startTime = typeof token.startTime === "number" ? Math.max(0, token.startTime) : prevEnd;

            let nextStart = null;
            for (let k = w + 1; k < cloned.length; k++) {
              if (typeof cloned[k].startTime === "number") {
                nextStart = cloned[k].startTime;
                break;
              }
            }

            let endTime = typeof token.endTime === "number" ? token.endTime : nextStart ?? resolvedEnd;
            if (endTime < startTime) endTime = startTime;

            normalizedWords.push({
              word: token.word,
              startTime,
              endTime,
              time: Math.max(0, endTime - startTime),
            });
          }
        }

        if (!normalizedWords || normalizedWords.length === 0) {
          normalizedWords = [
            {
              word: line.lineText,
              startTime: line.lineStart,
              endTime: resolvedEnd,
              time: Math.max(0, resolvedEnd - line.lineStart),
            },
          ];
        }
      }

      synced.push({
        text: line.lineText,
        originalText: line.lineText,
        startTime: line.lineStart,
        endTime: resolvedEnd,
        ...(normalizedWords ? { words: normalizedWords } : {}),
      });

      if (karaoke) {
        karaoke.push({
          startTime: line.lineStart,
          endTime: resolvedEnd,
          text: normalizedWords,
          words: normalizedWords,
          originalText: line.lineText,
        });
      }

      unsynced.push({
        text: line.lineText,
        originalText: line.lineText,
      });
    }

    return { karaoke, synced, unsynced };
  }

  return { parse, parseTimestampMs };
})();

if (typeof module !== "undefined" && module.exports) {
  module.exports = TTMLParser;
}
