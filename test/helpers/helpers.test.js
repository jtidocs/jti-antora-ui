'use strict'

const { describe, it } = require('node:test')
const assert = require('node:assert/strict')
const h = (name) => require(`../../src/helpers/${name}`)

// Handlebars passes an options object as the last argument of every helper call.
const options = {}

describe('and', () => {
  const and = h('and')
  it('returns the logical AND of two values', () => {
    assert.equal(and(true, true, options), true)
    assert.equal(and(true, false, options), false)
    assert.equal(and(0, true, options), 0)
  })
  it('supports more than two values', () => {
    assert.equal(and(1, 2, 3, options), true)
    assert.equal(and(1, 0, 3, options), false)
  })
  it('requires at least two arguments', () => {
    assert.throws(() => and(true, options), /at least 2 arguments/)
  })
})

describe('or', () => {
  const or = h('or')
  it('returns the logical OR of two values', () => {
    assert.equal(or(false, true, options), true)
    assert.equal(or(false, 0, options), 0)
    assert.equal(or('a', false, options), 'a')
  })
  it('supports more than two values', () => {
    assert.equal(or(0, '', 3, options), true)
    assert.equal(or(0, '', null, options), false)
  })
  it('requires at least two arguments', () => {
    assert.throws(() => or(true, options), /at least 2 arguments/)
  })
})

describe('eq / ne / not', () => {
  it('eq compares strictly', () => {
    assert.equal(h('eq')(1, 1), true)
    assert.equal(h('eq')(1, '1'), false)
  })
  it('ne compares strictly', () => {
    assert.equal(h('ne')(1, 2), true)
    assert.equal(h('ne')(1, 1), false)
    assert.equal(h('ne')(1, '1'), true)
  })
  it('not negates truthiness', () => {
    assert.equal(h('not')(0), true)
    assert.equal(h('not')('x'), false)
  })
})

describe('increment', () => {
  const increment = h('increment')
  it('adds one', () => assert.equal(increment(4), 5))
  it('treats a missing value as zero', () => {
    assert.equal(increment(undefined), 1)
    assert.equal(increment(null), 1)
  })
})

describe('detag', () => {
  const detag = h('detag')
  it('removes tags', () => assert.equal(detag('<em>Hello</em> <a href="x">world</a>'), 'Hello world'))
  it('passes through empty and missing values', () => {
    assert.equal(detag(''), '')
    assert.equal(detag(undefined), undefined)
  })
})

describe('year', () => {
  it('returns the current year as a string', () => {
    assert.equal(h('year')(), String(new Date().getFullYear()))
  })
})

describe('buildTime', () => {
  it('returns a date followed by a time', () => {
    assert.match(h('buildTime')(), /^\d{4}-\d{2}-\d{2} .+\d/)
  })
  it('returns the same value on every call', () => {
    const buildTime = h('buildTime')
    assert.equal(buildTime(), buildTime())
  })
})

describe('log', () => {
  it('logs its arguments except the options object', (t) => {
    const log = t.mock.method(console, 'log', () => {})
    h('log')('a', 'b', options)
    assert.deepEqual(log.mock.calls[0].arguments, ['log helper: ', 'a', 'b'])
  })
})

describe('relativize', () => {
  const relativize = h('relativize')
  const ctx = (url, sitePath) => ({ data: { root: { page: { url }, site: { path: sitePath } } } })

  it('returns # when there is no target', () => assert.equal(relativize('', ctx('/a/')), '#'))
  it('returns relative and external targets unchanged', () => {
    assert.equal(relativize('page.html', ctx('/a/b.html')), 'page.html')
    assert.equal(relativize('https://example.org/', ctx('/a/b.html')), 'https://example.org/')
  })
  it('relativizes an absolute target against the current page', () => {
    assert.equal(relativize('/a/c.html', ctx('/a/b.html')), 'c.html')
    assert.equal(relativize('/x/y.html', ctx('/a/b.html')), '../x/y.html')
  })
  it('links to a directory with a trailing slash', () => {
    assert.equal(relativize('/x/', ctx('/a/b.html')), '../x/')
  })
  it('preserves the hash', () => {
    assert.equal(relativize('/a/c.html#top', ctx('/a/b.html')), 'c.html#top')
  })
  it('returns only the hash for the current page', () => {
    assert.equal(relativize('/a/b.html#top', ctx('/a/b.html')), '#top')
    assert.equal(relativize('/a/b.html', ctx('/a/b.html')), 'b.html')
    assert.equal(relativize('/a/', ctx('/a/')), './')
  })
  it('prefixes the site path when the page URL is unknown', () => {
    assert.equal(relativize('/a/c.html', ctx(undefined, '/docs')), '/docs/a/c.html')
  })
  it('accepts the legacy (to, from, ctx) form', () => {
    assert.equal(relativize('/a/c.html', '/a/b.html', ctx('/ignored')), 'c.html')
  })
})

describe('pdfLink', () => {
  const pdfLink = h('pdfLink')
  const ctx = (componentVersion) => ({ data: { root: { page: { componentVersion } } } })
  const cv = (over) => ({
    name: 'sample',
    title: 'Sample Product',
    version: '2.1',
    asciidoc: { attributes: { assemblerEnabled: true } },
    ...over,
  })

  it('returns false without a component version or context', () => {
    assert.equal(pdfLink(undefined), false)
    assert.equal(pdfLink(ctx(undefined)), false)
  })
  it('returns false when the assembler is not enabled', () => {
    assert.equal(pdfLink(ctx(cv({ asciidoc: { attributes: {} } }))), false)
    assert.equal(pdfLink(ctx(cv({ asciidoc: undefined }))), false)
  })
  it('returns false for the ROOT component', () => {
    assert.equal(pdfLink(ctx(cv({ name: 'ROOT' }))), false)
  })
  it('builds the PDF path from component, version, and title', () => {
    assert.equal(pdfLink(ctx(cv())), 'sample/2.1/Sample_Product-2-1.pdf')
  })
  it('omits the version when there is none', () => {
    assert.equal(pdfLink(ctx(cv({ version: '' }))), 'sample/Sample_Product.pdf')
  })
  it('removes entities and punctuation from the title', () => {
    assert.equal(pdfLink(ctx(cv({ title: 'Q&amp;A: Tips, Tricks' }))), 'sample/2.1/QA_Tips_Tricks-2-1.pdf')
  })
})
