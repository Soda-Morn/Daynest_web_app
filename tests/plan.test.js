import { describe, expect, it } from 'vitest'
import { buildPlan, planEnd, studyDays } from '@/utils/plan'

// 2027-01-04 is a Monday.
const MON = '2027-01-04'
const MWF = [1, 3, 5]

describe('plans', () => {
  it('works out the inclusive end date', () => {
    expect(planEnd(MON, 'w1')).toBe('2027-01-10')
    expect(planEnd(MON, 'w2')).toBe('2027-01-17')
    expect(planEnd(MON, 'm1')).toBe('2027-02-03')
  })

  it('lists study days on the chosen weekdays', () => {
    expect(studyDays(MON, '2027-01-10', MWF)).toEqual(['2027-01-04', '2027-01-06', '2027-01-08'])
    expect(studyDays(MON, '2027-01-10', [])).toEqual([])
    // Needs 5 days: keeps going past the end.
    expect(studyDays(MON, '2027-01-10', MWF, 5)).toEqual(['2027-01-04', '2027-01-06', '2027-01-08', '2027-01-11', '2027-01-13'])
  })

  it('gives each topic its own day, in order', () => {
    const p = buildPlan({ topics: ['Variables', 'Loops'], start: MON, end: '2027-01-10', weekdays: MWF, practice: false })
    expect(p.topicTasks).toEqual([
      { title: 'Variables', date: '2027-01-04' },
      { title: 'Loops', date: '2027-01-06' },
    ])
    expect(p.repeat).toBeNull()
    expect(p.sessions).toBe(2)
  })

  it('fills the remaining days with practice when asked', () => {
    const p = buildPlan({ topics: ['Variables'], start: MON, end: '2027-01-10', weekdays: MWF, practice: true })
    expect(p.repeat).toEqual({ startDate: '2027-01-06', until: '2027-01-10', count: 2 })
    expect(p.sessions).toBe(3)
  })

  it('extends the end when the topics need more days', () => {
    const p = buildPlan({ topics: ['a', 'b', 'c', 'd'], start: MON, end: '2027-01-10', weekdays: MWF, practice: true })
    expect(p.overflow).toBe(true)
    expect(p.end).toBe('2027-01-11')
    expect(p.repeat).toBeNull()
  })

  it('is one weekly task when there are no topics', () => {
    const p = buildPlan({ topics: [], start: '2027-01-05', end: '2027-01-17', weekdays: MWF, practice: false })
    expect(p.repeat).toEqual({ startDate: '2027-01-06', until: '2027-01-17', count: 5 })
    expect(p.topicTasks).toEqual([])
  })
})
