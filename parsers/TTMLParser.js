const TTMLParser = (() => {
  const SKIPPED_ROLES = new Set(["x-translation", "x-roman"]);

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

  function parseAgents(root) {
    const agents = Object.create(null);
    const agentNodes = collectElementsByTag(root, "agent");
    for (const node of agentNodes) {
      const id = (getAttr(node.attrs, ["xml:id", "id"]) || "").trim();
      if (!id) continue;
      const rawType = (getAttr(node.attrs, ["type"]) || "person").trim().toLowerCase();
      const type = rawType === "group" || rawType === "other" ? rawType : "person";
      const nameNode = collectElementsByTag(node, "name")[0];
      const rawName = nameNode ? extractPlainNodeText(nameNode).replace(/\s+/g, " ").trim() : "";
      const name = rawName && !/^v\d+$/i.test(rawName) ? rawName : "";
      agents[id] = { id, type, name };
    }
    return agents;
  }

  function normalizeTokensToWords(rawTokens, startTime, endTime, fallbackText, allowSingleFallback, mergeEdgeParens = false) {
    const timedTokens = rawTokens.filter((t) => typeof t.startTime === "number");
    let normalizedWords = null;

    if (timedTokens.length > 0) {
      let cloned = rawTokens.map((t) => ({ ...t }));
      if (mergeEdgeParens && cloned.length > 1) {
        if (typeof cloned[0].startTime !== "number" && /^[\(\（\s]+$/.test(cloned[0].word)) {
          cloned[1].word = cloned[0].word.replace(/^\s+/, "") + cloned[1].word;
          cloned.shift();
        }
        if (cloned.length > 1) {
          const last = cloned[cloned.length - 1];
          if (typeof last.startTime !== "number" && /^[\)\）\s]+$/.test(last.word)) {
            cloned[cloned.length - 2].word += last.word.replace(/\s+$/, "");
            cloned.pop();
          }
        }
      }
      if (cloned.length > 0) {
        cloned[0].word = cloned[0].word.replace(/^\s+/, "");
        cloned[cloned.length - 1].word = cloned[cloned.length - 1].word.replace(/\s+$/, "");
      }

      normalizedWords = [];
      for (let w = 0; w < cloned.length; w++) {
        const token = cloned[w];
        if (!token.word) continue;
        const prevEnd = normalizedWords.length > 0 ? normalizedWords[normalizedWords.length - 1].endTime : startTime;
        const wordStart = typeof token.startTime === "number" ? Math.max(0, token.startTime) : prevEnd;

        let nextStart = null;
        for (let k = w + 1; k < cloned.length; k++) {
          if (typeof cloned[k].startTime === "number") {
            nextStart = cloned[k].startTime;
            break;
          }
        }

        let wordEnd = typeof token.endTime === "number" ? token.endTime : nextStart ?? endTime;
        if (wordEnd < wordStart) wordEnd = wordStart;

        normalizedWords.push({
          word: token.word,
          startTime: wordStart,
          endTime: wordEnd,
          time: Math.max(0, wordEnd - wordStart),
        });
      }
    }

    if ((!normalizedWords || normalizedWords.length === 0) && allowSingleFallback && fallbackText) {
      normalizedWords = [
        {
          word: fallbackText,
          startTime,
          endTime,
          time: Math.max(0, endTime - startTime),
        },
      ];
    }

    return normalizedWords;
  }

  function parse(ttmlText, durationMs = 0) {
    if (typeof ttmlText !== "string" || !ttmlText.trim()) return null;

    const root = parseXmlTree(ttmlText);
    if (!root) return null;

    const agentsMap = parseAgents(root);
    const paragraphs = collectElementsByTag(root, "p");
    if (!paragraphs.length) return null;

    const rawLines = [];

    for (const pNode of paragraphs) {
      const mainTokens = [];
      const bgTokens = [];
      let hasMainTimedWords = false;
      let hasBgTimedWords = false;
      const rootIsBg = getRole(pNode) === "x-bg";

      const walk = (node, inBg) => {
        const activeTokens = inBg ? bgTokens : mainTokens;
        for (let i = 0; i < node.children.length; i++) {
          const child = node.children[i];
          if (child.type === "text") {
            const rawText = child.text || "";
            if (!rawText) continue;

            if (/^\s+$/.test(rawText)) {
              // Drop XML pretty-print indentation containing newlines; preserve horizontal word spaces.
              if (!/[\r\n]/.test(rawText) && activeTokens.length > 0) {
                const hasMoreContent = node.children.slice(i + 1).some((sibling) => {
                  if (sibling.type === "text") return /\S/.test(sibling.text || "");
                  if (isSkippedNode(sibling)) return false;
                  if (!inBg && getRole(sibling) === "x-bg") return false;
                  return extractPlainNodeText(sibling).trim().length > 0;
                });
                if (hasMoreContent && !/\s$/.test(activeTokens[activeTokens.length - 1].word)) {
                  activeTokens[activeTokens.length - 1].word += " ";
                }
              }
              continue;
            }

            const cleaned = rawText.replace(/[\r\n\t]+/g, " ");
            if (activeTokens.length > 0 && !/^\s/.test(cleaned) && !/\s$/.test(activeTokens[activeTokens.length - 1].word)) {
              activeTokens[activeTokens.length - 1].word += cleaned;
            } else {
              activeTokens.push({ word: cleaned, startTime: null, endTime: null });
            }
            continue;
          }

          if (child.type !== "element" || isSkippedNode(child)) continue;

          const childIsBg = inBg || getRole(child) === "x-bg";
          const targetTokens = childIsBg ? bgTokens : mainTokens;

          if (child.tag === "br" || child.tag.endsWith(":br")) {
            if (targetTokens.length > 0 && !/\s$/.test(targetTokens[targetTokens.length - 1].word)) {
              targetTokens[targetTokens.length - 1].word += " ";
            }
            continue;
          }

          const spanBegin = parseTimestampMs(getAttr(child.attrs, ["begin"]));
          const spanEnd = parseTimestampMs(getAttr(child.attrs, ["end"]));
          const spanDur = parseTimestampMs(getAttr(child.attrs, ["dur"]));

          if ((child.tag === "span" || child.tag.endsWith(":span")) && hasTimedSpanChild(child)) {
            walk(child, childIsBg);
            continue;
          }

          if (spanBegin !== null) {
            const spanText = extractPlainNodeText(child).replace(/[\r\n\t]+/g, " ");
            if (!spanText) continue;
            if (childIsBg) hasBgTimedWords = true;
            else hasMainTimedWords = true;
            const resolvedSpanEnd = spanEnd !== null ? spanEnd : spanDur !== null ? spanBegin + spanDur : null;
            targetTokens.push({
              word: spanText,
              startTime: spanBegin,
              endTime: resolvedSpanEnd !== null && resolvedSpanEnd >= spanBegin ? resolvedSpanEnd : null,
            });
            continue;
          }

          walk(child, childIsBg);
        }
      };

      walk(pNode, rootIsBg);

      const mainText = mainTokens
        .map((t) => t.word)
        .join("")
        .replace(/\s+/g, " ")
        .trim();
      const bgText = bgTokens
        .map((t) => t.word)
        .join("")
        .replace(/\s+/g, " ")
        .trim();

      if (!mainText && !bgText) continue;

      const isBackground = !mainText && Boolean(bgText);
      const lineText = isBackground ? bgText : mainText;
      const lineTokens = isBackground ? bgTokens : mainTokens;
      const hasTimedWords = isBackground ? hasBgTimedWords : hasMainTimedWords;
      const bgData = !isBackground && bgText ? { text: bgText, tokens: bgTokens, hasTimedWords: hasBgTimedWords } : null;

      let lineStart = parseTimestampMs(getAttr(pNode.attrs, ["begin"]));
      let lineEnd = parseTimestampMs(getAttr(pNode.attrs, ["end"]));
      const lineDur = parseTimestampMs(getAttr(pNode.attrs, ["dur"]));

      if (lineStart === null) {
        const firstTimed = lineTokens.find((t) => typeof t.startTime === "number") || bgTokens.find((t) => typeof t.startTime === "number");
        lineStart = firstTimed ? firstTimed.startTime : null;
      }
      if (lineStart === null) continue;

      if (lineEnd === null && lineDur !== null) {
        lineEnd = lineStart + lineDur;
      }

      const rawAgent = (getAttr(pNode.attrs, ["ttm:agent", "agent"]) || "").trim();
      const agentMeta = rawAgent ? agentsMap[rawAgent] : null;
      const agentType = agentMeta?.type || (rawAgent === "v1000" ? "group" : rawAgent ? "person" : "");
      const performer = agentMeta?.name || "";

      rawLines.push({
        lineText,
        lineStart,
        lineEnd,
        tokens: lineTokens,
        hasTimedWords,
        isBackground,
        bgData,
        agent: rawAgent,
        agentType,
        performer,
      });
    }

    if (!rawLines.length) return null;

    rawLines.sort((a, b) => a.lineStart - b.lineStart);

    const hasAnyWordSync = rawLines.some((line) => line.hasTimedWords || line.bgData?.hasTimedWords);
    const synced = [];
    const karaoke = hasAnyWordSync ? [] : null;
    const unsynced = [];

    for (let i = 0; i < rawLines.length; i++) {
      const line = rawLines[i];
      const nextLineStart = rawLines[i + 1]?.lineStart;
      const allLineTokens = line.bgData ? [...line.tokens, ...line.bgData.tokens] : line.tokens;
      const maxTokenEnd = allLineTokens.reduce(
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

      const normalizedWords = hasAnyWordSync
        ? normalizeTokensToWords(line.tokens, line.lineStart, resolvedEnd, line.lineText, true, line.isBackground)
        : null;

      let bgVocal = null;
      if (line.bgData) {
        const bgTimed = line.bgData.tokens.filter((t) => typeof t.startTime === "number");
        const bgStart = bgTimed.length > 0 ? bgTimed[0].startTime : line.lineStart;
        const bgMaxEnd = bgTimed.reduce(
          (mx, t) => Math.max(mx, t.endTime ?? t.startTime ?? bgStart),
          bgStart
        );
        const bgEnd = Math.max(bgStart, bgTimed.length > 0 ? bgMaxEnd : resolvedEnd);
        const bgWords = line.bgData.hasTimedWords
          ? normalizeTokensToWords(line.bgData.tokens, bgStart, bgEnd, line.bgData.text, false, true)
          : null;
        bgVocal = {
          text: line.bgData.text,
          startTime: bgStart,
          endTime: bgEnd,
          ...(bgWords?.length ? { words: bgWords } : {}),
        };
      }

      const vocalMeta = {
        ...(line.performer ? { performer: line.performer } : {}),
        ...(line.agent ? { agent: line.agent } : {}),
        ...(line.agentType ? { agentType: line.agentType } : {}),
        ...(line.isBackground ? { isBackground: true } : {}),
        ...(bgVocal ? { bgVocal } : {}),
      };

      synced.push({
        text: line.lineText,
        originalText: line.lineText,
        startTime: line.lineStart,
        endTime: resolvedEnd,
        ...(normalizedWords ? { words: normalizedWords } : {}),
        ...vocalMeta,
      });

      if (karaoke) {
        karaoke.push({
          startTime: line.lineStart,
          endTime: resolvedEnd,
          text: normalizedWords,
          words: normalizedWords,
          originalText: line.lineText,
          ...vocalMeta,
        });
      }

      unsynced.push({
        text: line.lineText,
        originalText: line.lineText,
        ...vocalMeta,
      });
    }

    return { karaoke, synced, unsynced };
  }

  return { parse, parseTimestampMs };
})();

if (typeof module !== "undefined" && module.exports) {
  module.exports = TTMLParser;
}
