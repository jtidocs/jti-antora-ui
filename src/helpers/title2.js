'use strict'

/**
 * Applies ADA Title II / WCAG 2.1 AA fixes to the HTML Asciidoctor generates, so they work without JavaScript.
 * Usage: {{{title2 page.contents}}}
 *
 * - Adds a title to <object> elements (interactive SVGs), using the fallback alt text.
 * - Adds a title to the <iframe> in a video block, using the block title.
 * - Adds role="presentation" to the layout tables in colist, hdlist, and admonition blocks.
 * - Adds role="presentation" to any table the author marks with the `layout` role, e.g. [.layout,cols="a,a"].
 * - Removes the deprecated type attribute from <ol> elements and frameborder from <iframe> elements.
 * - Unwraps the <p> inside tab labels, which is not valid inside role="tab".
 * - Adds scope="col" to the header cells in a table's <thead>.
 *
 * Elements that already have the attribute are left alone, so the helper is idempotent.
 */

const QUICK_CHECK_RX = new RegExp(
  [
    '<object\\b',
    '<thead\\b',
    '<ol\\b[^>]*\\btype=',
    '<iframe\\b[^>]*\\bframeborder=',
    '<li\\b[^>]*\\btab\\b',
    '<table\\b[^>]*\\blayout\\b',
    '<div class="(?:videoblock|colist|hdlist|admonitionblock)',
  ].join('|')
)

const OBJECT_RX = /<object\b([^>]*)>([\s\S]*?)<\/object>/g
const ALT_RX = /<span class="alt">([\s\S]*?)<\/span>/
const VIDEO_BLOCK_RX = /<div class="videoblock[^"]*">[\s\S]*?<\/div>\s*<\/div>/g
const VIDEO_TITLE_RX = /<div class="title">([\s\S]*?)<\/div>/
const IFRAME_RX = /<iframe\b([^>]*)>/
const LAYOUT_TABLE_RX =
  /(<div class="(?:colist|hdlist|admonitionblock)[^"]*">\s*(?:<div class="title">[\s\S]*?<\/div>\s*)?)<table\b([^>]*)>/g

const AUTHOR_LAYOUT_TABLE_RX = /<table\b([^>]*\bclass="[^"]*\blayout\b[^"]*"[^>]*)>/g
const THEAD_RX = /<thead\b[\s\S]*?<\/thead>/g
const TH_RX = /<th\b([^>]*)>/g

const OL_TYPE_RX = /<ol\b[^>]*>/g
const IFRAME_TAG_RX = /<iframe\b[^>]*>/g
const TAB_RX = /(<li\b[^>]*\bclass="[^"]*\btab\b[^"]*"[^>]*>)\s*<p>([\s\S]*?)<\/p>\s*(?=<\/li>)/g

const DEFAULT_IMAGE_TITLE = 'An image'
const DEFAULT_VIDEO_TITLE = 'A video'

const hasAttr = (attrs, name) => new RegExp(`(?:^|\\s)${name}\\s*=`).test(attrs)

// Reduces generated HTML to plain text that is safe inside a double-quoted attribute.
function toAttrText (html, fallback) {
  const text = html
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .replace(/"/g, '&quot;')
    .trim()
  return text || fallback
}

function titleObjects (html) {
  return html.replace(OBJECT_RX, (match, attrs, inner) => {
    if (hasAttr(attrs, 'title')) return match
    const alt = ALT_RX.exec(inner)
    const title = toAttrText(alt ? alt[1] : '', DEFAULT_IMAGE_TITLE)
    return `<object${attrs} title="${title}">${inner}</object>`
  })
}

function titleVideos (html) {
  return html.replace(VIDEO_BLOCK_RX, (block) => {
    const iframe = IFRAME_RX.exec(block)
    if (!iframe || hasAttr(iframe[1], 'title')) return block
    const blockTitle = VIDEO_TITLE_RX.exec(block)
    const title = toAttrText(blockTitle ? blockTitle[1] : '', DEFAULT_VIDEO_TITLE)
    return block.replace(IFRAME_RX, () => `<iframe${iframe[1]} title="${title}">`)
  })
}

function presentTables (html) {
  return html.replace(LAYOUT_TABLE_RX, (match, prefix, attrs) =>
    hasAttr(attrs, 'role') ? match : `${prefix}<table${attrs} role="presentation">`
  )
}

function presentAuthorTables (html) {
  return html.replace(AUTHOR_LAYOUT_TABLE_RX, (match, attrs) =>
    hasAttr(attrs, 'role') ? match : `<table${attrs} role="presentation">`
  )
}

function scopeHeaders (html) {
  return html.replace(THEAD_RX, (thead) =>
    thead.replace(TH_RX, (match, attrs) => (hasAttr(attrs, 'scope') ? match : `<th${attrs} scope="col">`))
  )
}

const stripAttr = (name) => (tag) => tag.replace(new RegExp(`\\s${name}="[^"]*"`), '')

function removeDeprecated (html) {
  return html.replace(OL_TYPE_RX, stripAttr('type')).replace(IFRAME_TAG_RX, stripAttr('frameborder'))
}

function unwrapTabLabels (html) {
  return html.replace(TAB_RX, '$1$2')
}

// Antora supplies page.contents as a Buffer; Handlebars stringifies it on output, so return a string for those.
module.exports = (contents) => {
  const html = Buffer.isBuffer(contents) ? contents.toString() : contents
  if (typeof html !== 'string' || !QUICK_CHECK_RX.test(html)) return html
  const fixes = [titleObjects, titleVideos, presentTables, presentAuthorTables, scopeHeaders, removeDeprecated]
  return unwrapTabLabels(fixes.reduce((result, fix) => fix(result), html))
}
