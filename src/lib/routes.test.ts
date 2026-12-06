import { describe, expect, it } from 'vitest'
import { climbFrom, climbsByCrag, cragsOf, fold, indexRoutes, parseCsv, readRoutes, routeText, searchRoutes, sectorsAt, styleText, type Route } from './routes'

// The header row of the Routes tab, and a few made-up rows in its shape.
const HEADER = 'ID,Crag #,Crag,Province,Sector,No.,Route,Pitch,Grade,Length (m),Guide notes,Sent,Times logged,Guide page'
const ROWS = [
  '1,1,Erto,Pordenone,Piccolo Eden,1,S.N.,,?,12,,,0,19',
  '2,1,Erto,Pordenone,Piccolo Eden,2,S.N.,,6a,12,,,0,19',
  '3,1,Erto,Pordenone,Centrale,1,"PIP CRASH",,7c,20,"Strapiombo, duro",,0,20',
  '4,2,Casso,Pordenone,Anfiteatro,1,"IL ""NERO""",,6b+,25,,,0,34',
]
const CSV = [HEADER, ...ROWS].join('\r\n') + '\r\n'

describe('parseCsv', () => {
  it('reads quotes, doubled quotes, commas and line breaks inside quotes', () => {
    expect(parseCsv('a,"b, c","say ""hi""","two\nlines"\n1,2,3,4')).toEqual([
      ['a', 'b, c', 'say "hi"', 'two\nlines'],
      ['1', '2', '3', '4'],
    ])
  })

  it('handles CRLF, a byte order mark and a missing last line break', () => {
    expect(parseCsv('﻿x,y\r\n1,2')).toEqual([
      ['x', 'y'],
      ['1', '2'],
    ])
  })

  it('keeps empty fields', () => {
    expect(parseCsv('a,,c\n')).toEqual([['a', '', 'c']])
  })
})

describe('readRoutes', () => {
  it('reads the Routes tab: id, crag, sector, number, name, grade', () => {
    const read = readRoutes(CSV)
    if (!('routes' in read)) throw new Error(read.error)
    expect(read.routes).toEqual([
      { id: 1, crag: 'Erto', sector: 'Piccolo Eden', no: '1', name: 'S.N.', grade: '?' },
      { id: 2, crag: 'Erto', sector: 'Piccolo Eden', no: '2', name: 'S.N.', grade: '6a' },
      { id: 3, crag: 'Erto', sector: 'Centrale', no: '1', name: 'PIP CRASH', grade: '7c' },
      { id: 4, crag: 'Casso', sector: 'Anfiteatro', no: '1', name: 'IL "NERO"', grade: '6b+' },
    ])
  })

  it('skips blank rows, rows without an ID, crag or name, and repeated IDs', () => {
    const read = readRoutes([HEADER, ROWS[0], ',,,,,,,,,,,,,', 'x,1,Erto,,S,1,A,,5a', '5,1,,,S,1,A,,5a', '6,1,Erto,,S,1,,,5a', ROWS[0].replace('S.N.', 'Copy'), ''].join('\n'))
    if (!('routes' in read)) throw new Error(read.error)
    expect(read.routes.map((r) => r.name)).toEqual(['S.N.'])
  })

  it('names the missing columns', () => {
    expect(readRoutes('Date,Route ID,Crag,Sector,Route,Grade\n2026-12-06,11,Erto,Piccolo Eden,IPOCRISIA,6b')).toEqual({
      error: 'This file has no ID, No. column. Export the Routes tab of the spreadsheet as CSV.',
    })
  })

  it('refuses a file without routes', () => {
    expect(readRoutes(HEADER)).toHaveProperty('error')
    expect(readRoutes('')).toHaveProperty('error')
  })
})

describe('crags and sectors', () => {
  const read = readRoutes(CSV)
  const routes = 'routes' in read ? read.routes : []

  it('lists crags alphabetically', () => {
    expect(cragsOf(routes)).toEqual(['Casso', 'Erto'])
  })

  it('groups a crag by sector in the order of the list', () => {
    expect(sectorsAt(routes, 'Erto').map((s) => [s.name, s.routes.map((r) => r.id)])).toEqual([
      ['Piccolo Eden', [1, 2]],
      ['Centrale', [3]],
    ])
    expect(sectorsAt(routes, 'Nowhere')).toEqual([])
  })

  it('shows number, name and grade', () => {
    expect(routeText({ no: '11', name: 'IPOCRISIA', grade: '6b' })).toBe('11. IPOCRISIA · 6b')
    expect(routeText({ no: '', name: 'IPOCRISIA', grade: '' })).toBe('IPOCRISIA')
  })

  it('snapshots a route as a climb', () => {
    const c = climbFrom(routes[2])
    expect(c).toMatchObject({ routeId: 3, crag: 'Erto', sector: 'Centrale', no: '1', name: 'PIP CRASH', grade: '7c' })
    expect(typeof c.id).toBe('string')
  })

  it('says how a climb went', () => {
    expect(styleText({})).toBe('')
    expect(styleText({ style: 'onsight' })).toBe('Onsight')
    expect(styleText({ style: 'redpoint' })).toBe('Redpoint')
    expect(styleText({ style: 'redpoint', tries: 4 })).toBe('Redpoint in 4 tries')
    expect(styleText({ style: 'redpoint', tries: 1 })).toBe('Redpoint in 1 try')
    expect(styleText({ style: 'try', tries: 1 })).toBe('1 try')
    expect(styleText({ style: 'try', tries: 3 })).toBe('3 tries')
    expect(styleText({ style: 'try' })).toBe('1 try')
  })

  it('groups climbs by crag in the order first climbed', () => {
    const [a, b, c] = [routes[3], routes[0], routes[2]].map(climbFrom)
    expect(climbsByCrag([a, b, c]).map((g) => [g.crag, g.climbs.map((x) => x.routeId)])).toEqual([
      ['Casso', [4]],
      ['Erto', [1, 3]],
    ])
  })
})

describe('searchRoutes', () => {
  const R = (id: number, crag: string, sector: string, name: string, grade = '6a'): Route => ({ id, crag, sector, no: String(id), name, grade })
  const routes = [
    R(1, 'Erto', 'Piccolo Eden', 'IPOCRISIA', '6b'),
    R(2, 'Erto', 'Big', 'IL RITORNO DÌ RINGO', '8b'),
    R(3, 'Casso', 'Anfiteatro', 'LA CAPRA'),
    R(4, 'Casso', 'Eden', 'PICCOLA VIA'),
    R(5, 'Erto', 'Big', 'CAPRA PICCOLA'),
  ]
  const index = indexRoutes(routes)
  const ids = (q: string, crag?: string) => searchRoutes(index, q, { crag }).routes.map((r) => r.id)

  it('folds case and accents', () => {
    expect(fold('Dì Ringo')).toBe('di ringo')
    expect(ids('di ringo')).toEqual([2])
  })

  it('finds by route, sector or crag, every word somewhere', () => {
    expect(ids('ipo')).toEqual([1])
    expect(ids('big')).toEqual([2, 5])
    expect(ids('casso')).toEqual([3, 4])
    expect(ids('erto big capra')).toEqual([5])
    expect(ids('8b')).toEqual([2])
    expect(ids('nowhere')).toEqual([])
    expect(ids('   ')).toEqual([])
  })

  it('puts names starting with the text first, then names with every word, then the crag being logged', () => {
    // "piccol": CAPRA PICCOLA and PICCOLA VIA by name, IPOCRISIA by its sector.
    expect(ids('piccol')).toEqual([4, 5, 1])
    expect(ids('capra')).toEqual([5, 3])
    // Equal fit (both by sector): the crag being logged comes first.
    expect(ids('eden')).toEqual([1, 4])
    expect(ids('eden', 'Casso')).toEqual([4, 1])
  })

  it('returns the first ones and the total', () => {
    expect(searchRoutes(index, 'a', { limit: 2 })).toMatchObject({ total: 4 })
    expect(searchRoutes(index, 'a', { limit: 2 }).routes.length).toBe(2)
  })
})
