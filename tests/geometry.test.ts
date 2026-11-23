// SPDX-FileCopyrightText: 2026 Tim Hegemann
// SPDX-License-Identifier: MIT

import { describe, expect, test } from 'vitest'
import { transform_point, mean, median, points_equal, recoverNearbyEndpoints } from '../lib/harvester/geometry_utils'
import { Path_Metadata, Stroke, default_stroke } from '../lib/harvester/wrappers'

describe('PDF coordinate transformations', () => {
  test.each([
    { matrix: [1, 0, 0, 1, 0, 0], expected: { x: 2, y: 3 } },
    { matrix: [2, 0, 0, 3, 10, -5], expected: { x: 14, y: 4 } },
    { matrix: [0, 1, -1, 0, 0, 0], expected: { x: -3, y: 2 } },
    { matrix: [1, 0, 0, -1, 0, 100], expected: { x: 2, y: 97 } },
    { matrix: [1, 2, 3, 1, 0, 0], expected: { x: 11, y: 7 } },
  ])('$matrix maps (2, 3) to $expected', ({ matrix, expected }) => {
    expect(transform_point(matrix as [number, number, number, number, number, number], 2, 3)).toEqual(expected)
  })
})

test('vertex bounds preserve center and area', () => {
  const vertex = Path_Metadata.default({ x: 20, y: 30 }, 10)
  expect(vertex.center()).toEqual({ x: 20, y: 30 })
  expect(vertex.getBounds()).toEqual([15, 25, 25, 35])
  expect(vertex.area()).toBe(100)
  expect(vertex.height_width_ratio()).toBe(1)
})

test('statistics handle unsorted input without mutation and reject empty input', () => {
  const values = [9, 1, 2]
  expect(median(values)).toBe(2)
  expect(mean(values)).toBe(4)
  expect(values).toEqual([9, 1, 2])
  expect(() => median([])).toThrow()
  expect(() => mean([])).toThrow()
})

test('120-sample curve includes every point from the 30-sample grid', () => {
  const curve = new Stroke('curve', default_stroke, [
    { x: 0, y: 0 }, { x: 10, y: 30 }, { x: 20, y: -10 }, { x: 30, y: 0 },
  ])
  const coarse = curve.toPolyLine(30)
  const fine = curve.toPolyLine(120)
  expect(coarse).toHaveLength(31)
  expect(fine).toHaveLength(121)
  coarse.forEach((point, index) => expect(fine[index * 4]).toEqual(point))
  expect(() => curve.toPolyLine(0)).toThrow('positive integer')
})

test('recovers a near endpoint in the direction of the stroke', () => {
  const vertex = Path_Metadata.default({ x: 10, y: 0 }, 2)
  const edge = new Stroke('line', default_stroke, [{ x: 0, y: 0 }, { x: 8.88, y: 0 }])
  const graph = new Map<Path_Metadata, Stroke[]>()
  recoverNearbyEndpoints(graph, [edge], [vertex])
  expect(edge.end_incident).toBe(vertex)
  expect(graph.get(vertex)).toEqual([edge])
})

test('recovery uses 60% of the vertex diagonal measured from its centre', () => {
  const vertex = Path_Metadata.default({ x: 10, y: 0 }, 2)
  const inside = new Stroke('line', default_stroke, [{ x: 0, y: 0 }, { x: 8.31, y: 0 }])
  const outside = new Stroke('line', default_stroke, [{ x: 0, y: 0 }, { x: 8.30, y: 0 }])
  recoverNearbyEndpoints(new Map(), [inside, outside], [vertex])
  expect(inside.end_incident).toBe(vertex)
  expect(outside.end_incident).toBeUndefined()
})

test('does not attach vertices behind or off the outward ray', () => {
  const edge = new Stroke('line', default_stroke, [{ x: 0, y: 0 }, { x: 8.88, y: 0 }])
  const behind = Path_Metadata.default({ x: 7.7, y: 0 }, 2)
  const beside = Path_Metadata.default({ x: 10, y: 1.5 }, 2)
  recoverNearbyEndpoints(new Map(), [edge], [behind, beside])
  expect(edge.end_incident).toBeUndefined()
})

test('chooses the nearest forward vertex and refuses equal-distance ambiguity', () => {
  const near = Path_Metadata.default({ x: 10, y: 0 }, 2)
  const far = Path_Metadata.default({ x: 10.1, y: 0 }, 2)
  const edge = new Stroke('line', default_stroke, [{ x: 0, y: 0 }, { x: 8.88, y: 0 }])
  recoverNearbyEndpoints(new Map(), [edge], [far, near])
  expect(edge.end_incident).toBe(near)
  const other = new Stroke('line', default_stroke, [{ x: 0, y: 0 }, { x: 8.88, y: 0 }])
  recoverNearbyEndpoints(new Map(), [other], [near, Path_Metadata.default({ x: 10, y: 0 }, 2)])
  expect(other.end_incident).toBeUndefined()
})

test('uses the final Bézier tangent and preserves existing connections', () => {
  const vertex = Path_Metadata.default({ x: 10, y: 0 }, 2)
  const edge = new Stroke('curve', default_stroke, [{ x: 0, y: 5 }, { x: 4, y: 0 }, { x: 8, y: 0 }, { x: 8.88, y: 0 }])
  const original = Path_Metadata.default({ x: 0, y: 5 }, 2)
  edge.start_incident = original
  recoverNearbyEndpoints(new Map(), [edge], [vertex])
  expect(edge.end_incident).toBe(vertex)
  expect(edge.start_incident).toBe(original)
})

test('point equality compares both coordinates', () => {
  expect(points_equal({ x: 1, y: 2 }, { x: 1, y: 2 })).toBe(true)
  expect(points_equal({ x: 1, y: 2 }, { x: 1, y: 3 })).toBe(false)
})
