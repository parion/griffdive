import messages from './zh-CN.json'
import { griffNames } from '../utils/griffNames'

// Keep English strings, catalog IDs and network messages unchanged.
// Revisit newly rendered text and accessible labels after Vue updates.
const dict = { ...griffNames, ...messages }
function dynamic(k) {
  if (/^Filed: .+, Class E\. Starting gear shown\.$/.test(k)) return '已登记：' + k.slice(7, k.lastIndexOf(', Class E')) + '，E 级。已显示初始装备。'
  let m
  const tr = x => exact(x) || x
  if ((m = k.match(/^Next drop: mission (\d+) of (\d+) · (.+) front$/i))) return '下次空降：任务 ' + m[1] + ' / ' + m[2] + ' · ' + tr(m[3]) + '战线'
  if ((m = k.match(/^(.+?): (.+) \(risk (\d+)\)$/i))) return tr(m[1]) + '：' + tr(m[2]) + '（风险 ' + m[3] + '）'
  if ((m = k.match(/^(.+?) \(risk (\d+)\)$/i))) return tr(m[1]) + '（风险 ' + m[2] + '）'
  if ((m = k.match(/^Risk (\d+) at difficulty (\d+)$/i))) return '风险 ' + m[1] + ' · 难度 ' + m[2]
  if ((m = k.match(/^Difficulty (\d+) · (\d+) skulls?$/i))) return '难度 ' + m[1] + ' · ' + m[2] + ' 骷髅'
  if ((m = k.match(/^(.+?) · (\d+) tokens?$/i))) return tr(m[1]) + ' · ' + m[2] + ' 枚代币'
  if ((m = k.match(/^([SABC]) tier(?:, (\d+) items?)?$/i))) return m[1] + ' 级' + (m[2] ? ' · ' + m[2] + ' 件物品' : '')
  if ((m = k.match(/^Mission reward · (.+)$/i))) return '任务奖励 · ' + m[1]
  if ((m = k.match(/^One roll per option · best (.+)$/i))) return '每个选项掷骰一次 · 最佳 ' + m[1]
  if ((m = k.match(/^(?:Squad Honors stat: )(.+)$/i))) return '小队荣誉统计项目：' + tr(m[1])
  if ((m = k.match(/^(.+?) banked a reward token\.$/))) return m[1] + ' 获得了一枚奖励代币。'
  if ((m = k.match(/^Mission (\d+) (?:\/|of) (\d+) (secured|failed)$/i))) return '任务 ' + m[1] + ' / ' + m[2] + ' ' + tr(m[3])
  if ((m = k.match(/^(\d+)% of the clock$/i))) return '剩余 ' + m[1] + '%'
  if ((m = k.match(/^· squad (\d+)$/i))) return '· 小队 ' + m[1]
  if ((m = k.match(/^(\d+) cr$/i))) return m[1] + ' 货币'
  if ((m = k.match(/^Swear (\d+) pacts?(.*)$/i))) return '立下 ' + m[1] + ' 项誓约' + m[2]
  if ((m = k.match(/^(Bans|Bank|Buy|Take|Choose|Claim|Remove|Select|Banned:|Set warbonds and variant:|Waiting on|Waiting for|With|Starting|Start operation|Next mission|Reroll|Rank|Open) (.+)$/i))) return tr(m[1]) + ' ' + tr(m[2])
  if ((m = k.match(/^(.+?) · (.+)$/)) && (exact(m[1]) || exact(m[2]))) return tr(m[1]) + ' · ' + tr(m[2])
  if ((m = k.match(/^(.*?)(?: at difficulty | · Difficulty )(\d+)$/i))) return tr(m[1]) + ' · 难度 ' + m[2]
  if ((m = k.match(/^(\d+) (.+)$/)) && exact(m[2])) return m[1] + ' ' + tr(m[2])
  return null
}

const lower = new Map(Object.entries(dict).map(([k, v]) => [k.toLowerCase(), v]))
const exact = s => dict[s] && Object.hasOwn(dict, s) ? dict[s] : lower.get(s.toLowerCase())
const patterns = [
  [/^(.+) · (\d+)$/, (x, n) => (exact(x) || x) + ' · ' + n],
  [/^(\d+) (divers?|missions?|operations?|items?|tokens?|credits?|options?|skulls?|stars?|warbonds?|pacts?|rewards?|picks?|stratagems?|boosters?|packs?|players?)$/i, (n, x) => n + ' ' + (exact(x) || exact(x.replace(/s$/, '')) || x)],
  [/^(Mission|Difficulty|Operation|Op|Risk|Tier|Bay|Class|Session|Room|Crusade|Dive|Pack|Step|Diver|Valor|Item|Rule|Page|Round)[: ]+([\dA-Z#]+)(.*)$/i, (x, n, t) => (exact(x) || x) + ' ' + n + t.replace(/ of /g, ' / ')],
  [/^(\d+) of (\d+)$/, (a, b) => a + ' / ' + b],
  [/^(\d+) (?:of|\/) (\d+) (.+)$/, (a, b, x) => a + ' / ' + b + ' ' + (exact(x) || x)],
  [/^(.+?)'s kit$/, x => x + '的装备'],
  [/^(.+?) (?:is )?ready$/, x => x + ' 已就绪'],
  [/^(.+?) (taken|skipped|sworn|held|broken|banned|locked|earned|banked)$/i, (x, y) => (exact(x) || x) + ' ' + (exact(y) || y)],
  [/^(.*?)(?: · | — )(.+)$/, (a, b) => (exact(a) || a) + ' · ' + (exact(b) || b)],
]
function convert(s, el) {
  if (!s || !/[a-z]/i.test(s) || s.length > 3500) return s
  const k = s.trim().replace(/\s+/g, ' ')
  if (k === 'only' && el?.closest('.condition-rule-text')?.textContent.match(/armor|盔甲/i)) return ''
  let v = exact(k) || dynamic(k)
  if (!v && !/[\u3400-\u9fff]/.test(k)) {
    for (const [pattern, format] of patterns) {
      const match = k.match(pattern)
      if (!match) continue
      v = format(...match.slice(1))
      if (v !== k) break
    }
  }
  return v && v !== k ? s.replace(s.trim(), () => v) : s
}
const skip = 'script,style,input:not([placeholder]),textarea:not([placeholder]),code,pre,[contenteditable=true],[translate=no],.rc-code,.code-ch,.diver-name,.player-name,.seat-name,.bay-name,.tag-name,.tm-name-input,.room-code,.callsign'
const attrs = ['title', 'aria-label', 'alt', 'placeholder', 'data-tooltip']
function visit(n) {
  if (n.nodeType === 3) {
    const s = n.nodeValue, v = convert(s, n.parentElement)
    if (v !== s) {
      const parent = n.parentElement
      // An option without a value otherwise submits its translated label.
      if (parent?.matches('option:not([value])')) parent.setAttribute('value', parent.value)
      n.nodeValue = v
    }
    return
  }
  if (n.nodeType !== 1 || n.matches(skip)) return
  for (const attr of attrs) {
    const original = n.getAttribute(attr)
    if (!original) continue
    const translated = convert(original, n)
    if (translated !== original) n.setAttribute(attr, translated)
  }
  n.childNodes.forEach(visit)
}
let installed = false
export function installChinese() {
  if (installed) return
  installed = true
  visit(document.documentElement)
  new MutationObserver((rs) => {
    for (const r of rs) {
      if (r.target.parentElement?.closest(skip)) continue
      if (r.type === 'childList') {
        if (!r.target.matches(skip)) r.addedNodes.forEach(visit)
      }
      else visit(r.target)
    }
  }).observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributeFilter: attrs })
}
