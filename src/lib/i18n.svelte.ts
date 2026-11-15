// gettext-style: the key is the English text. Russian loads with the bundle (it is small).
const RU: Record<string, string> = {
  'Rates {d}': 'Курсы {d}',
  'Offline · rates {d}': 'Нет сети · курсы {d}',
  'Updating…': 'Обновляю…',
  'Add currency': 'Добавить валюту',
  Currency: 'Валюта',
  Cancel: 'Отмена',
  Search: 'Поиск',
  'Code or name': 'Код или название',
  'Remove {c} from the list': 'Убрать {c} из списка',
  'No matches': 'Ничего не найдено',
  'Copied {v}': 'Скопировано {v}',
  'Copy failed': 'Не удалось скопировать',
  'Paste a number': 'Вставьте число',
  'Touch and hold, then Paste': 'Нажмите и удерживайте, затем «Вставить»',
  Use: 'Готово',
  'No number found': 'Число не найдено',
  Settings: 'Настройки',
  Done: 'Готово',
  Rates: 'Курсы',
  'Update every': 'Обновлять',
  '6 hours': 'каждые 6 часов',
  '12 hours': 'каждые 12 часов',
  '24 hours': 'раз в сутки',
  '7 days': 'раз в неделю',
  Manually: 'вручную',
  Source: 'Источник',
  Automatic: 'Автоматически',
  'Custom URL': 'Свой URL',
  'Update now': 'Обновить сейчас',
  'Rates of {d}': 'Курсы на {d}',
  'built into the app': 'встроены в приложение',
  'checked {t}': 'проверено {t}',
  'Rates updated': 'Курсы обновлены',
  'Could not update rates. Showing rates of {d}.': 'Не удалось обновить курсы. Показаны курсы на {d}.',
  'Manual rates': 'Свой курс',
  'Used instead of the market rate for this pair.': 'Используется вместо рыночного курса для этой пары.',
  Add: 'Добавить',
  Numbers: 'Числа',
  'Decimal places': 'Знаков после запятой',
  Auto: 'Авто',
  'Number format': 'Формат чисел',
  'Device format': 'Как на устройстве',
  Currencies: 'Валюты',
  'Shown on the main screen, 2 to 5.': 'На главном экране, от 2 до 5.',
  'Move up': 'Выше',
  'Move down': 'Ниже',
  Remove: 'Убрать',
  'Reset frequent currencies': 'Сбросить частые валюты',
  'Frequent currencies reset': 'Частые валюты сброшены',
  Appearance: 'Вид',
  Theme: 'Тема',
  System: 'Системная',
  Light: 'Светлая',
  Dark: 'Тёмная',
  Language: 'Язык',
  'Allow text selection': 'Разрешить выделение текста',
  Data: 'Данные',
  'Export data': 'Экспорт данных',
  'Reset all data': 'Удалить все данные',
  'Tap again to delete everything': 'Нажмите ещё раз, чтобы удалить всё',
  About: 'О приложении',
  'Works offline and converts as you type.': 'Работает без сети и пересчитывает по мере ввода.',
  'Nothing is collected or sent. The only network requests download exchange rates from the source selected in Rates.':
    'Ничего не собирается и не отправляется. Единственные запросы в сеть загружают курсы из источника, выбранного в разделе «Курсы».',
  'Rates are daily reference rates from the free fawazahmed0 currency-api (jsDelivr, mirror on currency-api.pages.dev), with open.er-api.com as a fallback. For reference, not for trading.':
    'Курсы — ежедневные справочные курсы из бесплатного fawazahmed0 currency-api (jsDelivr, зеркало currency-api.pages.dev), запасной источник — open.er-api.com. Для справки, не для торговли.',
  'Stored only on this device: your currencies, settings, recently used currencies and the last downloaded rates. Data → Reset all data removes everything.':
    'Хранится только на этом устройстве: ваши валюты, настройки, недавние валюты и последние загруженные курсы. «Данные → Удалить все данные» стирает всё.',
  'Install on iPhone: open in Safari, tap Share, then Add to Home Screen. On Android: Chrome menu, then Install app.':
    'Установка на iPhone: откройте в Safari, нажмите «Поделиться» → «На экран „Домой“». На Android: меню Chrome → «Установить приложение».',
  'Version {v}': 'Версия {v}',
  manual: 'свой',
  Backspace: 'Стереть',
  Clear: 'Очистить',
  'Hold or swipe left to clear': 'Удерживайте или смахните влево, чтобы очистить',
  'Change currency': 'Сменить валюту',
  Copy: 'Копировать',
  'Removed {c}': '{c} удалена',
  Undo: 'Вернуть',
  Edit: 'Изменить',
  Reorder: 'Переместить',
  Delete: 'Удалить',
  Change: 'Сменить',
  'At least 2 currencies': 'Нужно минимум 2 валюты',
};

export const L = $state({ lang: 'en' as 'en' | 'ru' });

export function t(key: string, vars?: Record<string, string | number>): string {
  let s = (L.lang === 'ru' && RU[key]) || key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace('{' + k + '}', String(v));
  return s;
}

export function resolveLang(pref: 'auto' | 'en' | 'ru'): 'en' | 'ru' {
  if (pref !== 'auto') return pref;
  const l = (navigator.languages && navigator.languages[0]) || navigator.language || 'en';
  return /^ru\b/i.test(l) ? 'ru' : 'en';
}
