'use strict'

const { describe, it } = require('node:test')
const assert = require('node:assert/strict')
const asciidoctor = require('@asciidoctor/core')()
const title2 = require('../../src/helpers/title2')

const convert = (src) => asciidoctor.convert(src, { safe: 'safe' })

describe('title2 helper', () => {
  it('passes non-string input through unchanged', () => {
    assert.equal(title2(undefined), undefined)
    assert.equal(title2(null), null)
    assert.equal(title2(''), '')
  })

  it('accepts the Buffer Antora supplies as page.contents', () => {
    const html = '<object data="a.svg"><span class="alt">A diagram</span></object>'
    assert.match(title2(Buffer.from(html)), /title="A diagram"/)
    assert.equal(title2(Buffer.from('<p>plain</p>')), '<p>plain</p>')
  })

  it('returns HTML without affected elements unchanged', () => {
    const html = '<div class="paragraph"><p>Hello</p></div><table><tr><td>x</td></tr></table>'
    assert.equal(title2(html), html)
  })

  describe('object elements', () => {
    it('uses the fallback alt text as the title', () => {
      const html = '<object type="image/svg+xml" data="a.svg"><span class="alt">A diagram</span></object>'
      assert.equal(
        title2(html),
        '<object type="image/svg+xml" data="a.svg" title="A diagram"><span class="alt">A diagram</span></object>'
      )
    })

    it('uses a default title when there is no alt text', () => {
      assert.match(title2('<object data="a.svg"></object>'), /title="An image"/)
      assert.match(title2('<object data="a.svg"><span class="alt"> </span></object>'), /title="An image"/)
    })

    it('strips markup from the alt text and escapes quotes', () => {
      const html = '<object data="a.svg"><span class="alt">A <b>"bold"</b> &amp; plain</span></object>'
      assert.match(title2(html), /title="A &quot;bold&quot; &amp; plain"/)
    })

    it('keeps an existing title', () => {
      const html = '<object data="a.svg" title="Mine"><span class="alt">Other</span></object>'
      assert.equal(title2(html), html)
    })

    it('titles every object on the page independently', () => {
      const html =
        '<object data="a.svg"><span class="alt">One</span></object>' +
        '<object data="b.svg"><span class="alt">Two</span></object>'
      const out = title2(html)
      assert.match(out, /title="One"/)
      assert.match(out, /title="Two"/)
    })
  })

  describe('video iframes', () => {
    it('uses the block title as the iframe title', () => {
      const html =
        '<div class="videoblock">\n<div class="title">Intro <em>tour</em></div>\n<div class="content">\n' +
        '<iframe src="https://example.org/v" frameborder="0" allowfullscreen></iframe>\n</div>\n</div>'
      assert.match(title2(html), /<iframe src="https:\/\/example.org\/v" [^>]*title="Intro tour">/)
    })

    it('uses a default title when the block has no title', () => {
      const html = '<div class="videoblock">\n<div class="content">\n<iframe src="x"></iframe>\n</div>\n</div>'
      assert.match(title2(html), /<iframe src="x" title="A video">/)
    })

    it('keeps an existing iframe title', () => {
      const html =
        '<div class="videoblock">\n<div class="content">\n<iframe src="x" title="Mine"></iframe>\n</div>\n</div>'
      assert.equal(title2(html), html)
    })

    it('does not borrow the iframe from a later video block', () => {
      const html =
        '<div class="videoblock">\n<div class="content">\n<video src="a.mp4" controls></video>\n</div>\n</div>\n' +
        '<div class="videoblock">\n<div class="title">Second</div>\n<div class="content">\n' +
        '<iframe src="x"></iframe>\n</div>\n</div>'
      const out = title2(html)
      assert.equal(out.match(/title="/g).length, 1)
      assert.match(out, /<iframe src="x" title="Second">/)
    })

    it('does not treat replacement patterns in the title specially', () => {
      const html =
        '<div class="videoblock">\n<div class="title">Costs $&amp; more</div>\n<div class="content">\n' +
        '<iframe src="x"></iframe>\n</div>\n</div>'
      assert.match(title2(html), /title="Costs \$&amp; more"/)
    })

    it('leaves iframes outside video blocks alone', () => {
      const html = '<div class="openblock"><iframe src="x"></iframe></div>'
      assert.equal(title2(html), html)
    })
  })

  describe('layout tables', () => {
    for (const cls of ['colist arabic', 'hdlist', 'admonitionblock note']) {
      it(`adds role="presentation" to the table in .${cls.split(' ')[0]}`, () => {
        const html = `<div class="${cls}">\n<table>\n<tr><td>x</td></tr>\n</table>\n</div>`
        assert.match(title2(html), /<table role="presentation">/)
      })
    }

    it('skips an optional block title before the table', () => {
      const html = '<div class="hdlist">\n<div class="title">Terms</div>\n<table>\n</table>\n</div>'
      assert.match(title2(html), /<table role="presentation">/)
    })

    it('keeps an existing role', () => {
      const html = '<div class="admonitionblock note">\n<table role="none">\n</table>\n</div>'
      assert.equal(title2(html), html)
    })

    it('leaves data tables nested in an admonition alone', () => {
      const html =
        '<div class="admonitionblock note">\n<table>\n<tr><td class="content">' +
        '<table class="tableblock"><tr><td>data</td></tr></table></td></tr>\n</table>\n</div>'
      const out = title2(html)
      assert.equal(out.match(/role="presentation"/g).length, 1)
      assert.match(out, /<table class="tableblock">/)
    })

    it('leaves ordinary tables alone', () => {
      const html = '<div class="tableblock"><table class="tableblock"></table></div>'
      assert.equal(title2(html), html)
    })
  })

  describe('with Asciidoctor output', () => {
    it('fixes an interactive SVG', () => {
      const out = title2(convert('image::a.svg[Network "map",opts=interactive]'))
      assert.match(out, /<object type="image\/svg\+xml" data="a.svg" title="Network &quot;map&quot;">/)
    })

    it('fixes a hosted video', () => {
      const out = title2(convert('.Product tour\nvideo::abc123[youtube]'))
      assert.match(out, /<iframe [^>]*title="Product tour">/)
    })

    it('fixes an admonition and a horizontal list', () => {
      const out = title2(convert('NOTE: Careful.\n\n[horizontal]\nterm:: definition'))
      assert.equal(out.match(/<table role="presentation">/g).length, 2)
    })

    it('is idempotent', () => {
      const html = convert(
        'image::a.svg[Map,opts=interactive]\n\nvideo::abc123[vimeo]\n\nTIP: Hint.\n\n[horizontal]\nterm:: definition'
      )
      const once = title2(html)
      assert.equal(title2(once), once)
    })
  })
})
