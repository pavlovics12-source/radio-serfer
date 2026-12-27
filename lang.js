'use strict';
// Missing in the browsers of LG TVs up to 2023.
if (!AbortSignal.timeout) AbortSignal.timeout = ms => { const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal; };
// Two languages. The Russian text is the key; T() gives its English version, {0} and {1} are filled from the arguments.
const LANG = (() => {
  const asked = new URLSearchParams(location.search).get('lang');
  try {
    if (asked === 'en' || asked === 'ru') { localStorage.setItem('radio.ui', JSON.stringify(asked)); return asked; }
    const kept = JSON.parse(localStorage.getItem('radio.ui')); if (kept === 'en' || kept === 'ru') return kept;
    if (Object.keys(localStorage).some(k => k.startsWith('radio.'))) return 'ru';   // used it before there was a choice
  } catch {}
  return (navigator.languages || [navigator.language || 'ru']).some(l => /^ru/i.test(l)) ? 'ru' : 'en';
})();
const LOCALE = LANG === 'en' ? 'en-GB' : 'ru';
const EN = {
  'Радиосёрфер': 'Radio Surfer', ' – Радиосёрфер': ' – Radio Surfer', 'версия ': 'version ', 'Загружаю станции…': 'Loading stations…',
  'Радиостанции всего мира: крутите шкалу, ищите по стране и жанру, сохраняйте любимые.': 'Radio from all over the world: turn the dial, search by country and genre, keep your favourites.',
  'Шкала, громкость и таймер': 'Dial, volume and timer', 'Крутите шкалу': 'Turn the dial', 'или выберите станцию из списка': 'or pick a station from the list',
  'Показать на карте': 'Show on map', 'Шкала станций': 'Station dial', 'В избранное': 'Add to favourites', 'Предыдущая станция': 'Previous station',
  'Слушать': 'Listen', 'Остановить': 'Stop', 'Следующая станция': 'Next station', 'Сёрфинг': 'Surf', 'Остаться': 'Stay here',
  'Кнопки наушников листают': 'Headphone buttons browse', 'список, откуда включена станция': 'the list the station came from', 'только избранное': 'favourites only',
  'Громкость': 'Volume', 'Таймер сна': 'Sleep timer', 'выключен': 'off', '15 минут': '15 minutes', '30 минут': '30 minutes', '1 час': '1 hour', '1,5 часа': '1.5 hours',
  'Сёрфинг: по': 'Surfing: every', 'Называть станции': 'Say station names', 'всегда': 'always', 'только в сёрфинге': 'only while surfing', 'не называть': 'never', 'Голос': 'Voice', 'Проверить голос': 'Test the voice', 'Голос работает': 'The voice works', 'радио стояло после голоса, продолжаю': 'the radio had stopped after the voice, going on', 'голос остановил радио': 'the voice paused the radio', 'сёрфинг застрял, иду дальше': 'surfing got stuck, moving on', 'браузер не дал включить звук': 'the browser refused to start the sound', 'Журнал работы': 'Activity log',
  'На телевизор': 'Play on TV', 'На телевизоре: ': 'On TV: ', 'передаю на: ': 'casting to: ', 'передача закончена': 'casting ended', 'Не удалось подключиться к телевизору': 'Could not connect to the TV',
  'Проверяю голос…': 'Testing the voice…', 'голос: ': 'voice: ', 'нет записи': 'no recording', 'радио ушло на задний план': 'the radio went to the background', 'радио снова на экране': 'the radio is on screen again',
  'Этот браузер не умеет говорить. Откройте сайт в Chrome или Safari, не внутри другого приложения.': 'This browser cannot speak. Open the site in Chrome or Safari, not inside another app.',
  'Браузер произнёс «Голос работает». Если вы не услышали, прибавьте громкость и выключите беззвучный режим.': 'The browser said “The voice works”. If you did not hear it, turn the volume up and silent mode off.',
  'Голос не запустился ({0}, голосов: {1}). Проверьте, что в настройках устройства включён синтез речи и загружен голос.': 'The voice did not start ({0}, voices: {1}). Check that text-to-speech is on in the device settings and a voice is downloaded.',
  '10 секунд': '10 seconds', '20 секунд': '20 seconds', '40 секунд': '40 seconds', '1 минута': '1 minute',
  'Будильник': 'Alarm', 'Включить': 'Turn on', 'Выключить': 'Turn off', 'Слушать радио': 'Listen to the radio', 'Ещё 10 минут': '10 more minutes', 'Будильник, ': 'Alarm, ',
  'Зазвонит в {0}, через {1}. Не закрывайте Радиосёрфер и не выключайте звук на устройстве.': 'Rings at {0}, in {1}. Keep Radio Surfer open and the sound on your device turned on.',
  '{0} ч {1} мин': '{0} h {1} min', '{0} мин': '{0} min', 'Будильник на {0} пропущен: приложение спало': 'The {0} alarm was missed: the app was asleep',
  'Команд с наушников пока не было': 'No headphone commands yet', 'Журнал наушников': 'Headphone log', 'Команд пока не было': 'No commands yet',
  'Скопировать журнал': 'Copy log', 'Скопировано': 'Copied', 'Команды с наушников: ': 'Headphone commands: ', 'наушники: ': 'headphones: ',
  ' (повтор)': ' (repeat)', ' (повтор, пропущено)': ' (repeat, skipped)', '  после команды': '  after the command',
  'включить': 'play', 'пауза': 'pause', 'стоп': 'stop', 'следующая': 'next', 'предыдущая': 'previous', 'играет': 'playing', '{0} {1} | радио: {2}': '{0} {1} | radio: {2}', 'Версия {0}': 'Version {0}',
  'станция закрыла связь на паузе': 'the station closed the connection during a pause', 'браузер сам остановил звук': 'the browser stopped the sound by itself', 'Windows: изменились звуковые устройства': 'Windows: sound devices changed',
  'Разделы': 'Sections', 'Станции': 'Stations', 'Карта': 'Map', 'Избранное': 'Favourites', 'Избранное: ': 'Favourite: ', 'Недавние': 'Recent',
  'Название станции': 'Station name', 'Страна': 'Country', 'Язык': 'Language', 'Порядок': 'Order', 'Жанр': 'Genre', 'Быстрый выбор страны': 'Quick country choice',
  'Сначала популярные': 'Most popular first', 'Набирают слушателей': 'Trending', 'По голосам': 'By votes', 'Вперемешку': 'Shuffled',
  'Откройте страницу ключа на GitHub': 'Open the key page on GitHub', '. Название и срок уже заполнены.': '. The name and expiry are already filled in.',
  'В разделе Repository access выберите Only select repositories и отметьте radio-serfer-data.': 'Under Repository access choose Only select repositories and tick radio-serfer-data.',
  'Нажмите внизу Generate token и скопируйте ключ.': 'Press Generate token at the bottom and copy the key.', 'Вставьте ключ сюда:': 'Paste the key here:',
  'Ключ GitHub': 'GitHub key', 'Подключить': 'Connect', 'Подключить телефон': 'Connect a phone', 'Обновить сейчас': 'Update now', 'Отключить здесь': 'Disconnect here',
  'Синхронизировано в ': 'Synced at ', 'Ключ не подходит или закончился. Создайте новый.': 'The key is wrong or has expired. Create a new one.',
  'Нет связи с GitHub. Избранное сохранено здесь, повторю позже.': 'GitHub cannot be reached. Your favourites are saved here; will try again later.',
  'Общее избранное: включено': 'Shared favourites: on', 'Одно избранное на телефоне и компьютере': 'Same favourites on phone and computer', 'Подключаюсь…': 'Connecting…', 'Обновляю…': 'Updating…',
  'Это не похоже на ключ: он начинается с github_pat_.': 'This does not look like a key: it starts with github_pat_.', 'QR-код для телефона': 'QR code for the phone',
  'Наведите камеру телефона и откройте ссылку. В коде ваш ключ: не показывайте его другим.': 'Point the phone camera at it and open the link. The code holds your key: do not show it to others.',
  'Группы избранного': 'Favourite groups', 'Изменить группу': 'Edit group', 'Название группы': 'Group name', 'Переименовать': 'Rename', 'Расформировать': 'Ungroup',
  'Сохранить в файл': 'Save to file', 'Загрузить из файла': 'Load from file', 'Добавить свою станцию': 'Add your own station', 'Название': 'Name', 'https://адрес-потока': 'https://stream-address', 'Адрес потока': 'Stream address', 'Добавить': 'Add',
  'Новая группа': 'New group', 'Например, утренний джаз': 'For example, morning jazz', 'Отмена': 'Cancel', 'Сохранить': 'Save', 'Группы': 'Groups', 'Группы станции ': 'Groups of ', 'Все': 'All', 'Без группы': 'No group',
  'Карта станций': 'Station map', 'Глобус со станциями. Стрелки поворачивают, плюс и минус меняют масштаб. Список по стране доступен в фильтре.': 'A globe with stations. Arrows turn it, plus and minus zoom. The country filter gives the same stations as a list.',
  'Приблизить': 'Zoom in', 'Отдалить': 'Zoom out', 'Показать ещё': 'Show more', 'Каталог станций:': 'Station catalogue:', ', открытая база, которую ведёт сообщество.': ', an open database run by its community.',
  'Все жанры': 'All genres', 'Ретро': 'Retro', 'Поп': 'Pop', 'Рок': 'Rock', 'Джаз': 'Jazz', 'Классика': 'Classical', 'Электроника': 'Electronic', 'Эмбиент': 'Ambient', 'Лаундж': 'Lounge', 'Новости': 'News', 'Разговорное': 'Talk',
  '80-е': '80s', '90-е': '90s', 'Хип-хоп': 'Hip-hop', 'Соул': 'Soul', 'Блюз': 'Blues', 'Метал': 'Metal', 'Фолк': 'Folk', 'Регги': 'Reggae', 'Шансон': 'Chanson', 'Ещё жанры': 'More genres', 'Свернуть': 'Show fewer',
  'Все языки': 'All languages', 'Русский': 'Russian', 'Английский': 'English', 'Немецкий': 'German', 'Французский': 'French', 'Испанский': 'Spanish', 'Итальянский': 'Italian', 'Португальский': 'Portuguese', 'Украинский': 'Ukrainian',
  'Польский': 'Polish', 'Латышский': 'Latvian', 'Литовский': 'Lithuanian', 'Эстонский': 'Estonian', 'Иврит': 'Hebrew', 'Турецкий': 'Turkish', 'Японский': 'Japanese',
  'Вся Европа': 'All of Europe', 'Европа': 'Europe', 'Другие страны': 'Other countries', 'Весь мир': 'Whole world', 'Россия': 'Russia', 'Латвия': 'Latvia', 'Германия': 'Germany', 'Великобритания': 'United Kingdom', 'Австрия': 'Austria', 'Швейцария': 'Switzerland', 'Италия': 'Italy',
  'Без названия': 'Untitled', ' кбит/с': ' kbps', 'Каталог не отвечает': 'The catalogue is not responding', 'Каталог не отвечает.': 'The catalogue is not responding.', 'Готово к прослушиванию': 'Ready to play', 'Ничего не найдено': 'Nothing found',
  'Здесь появятся станции, которые вы отметите сердечком.': 'Stations you mark with a heart will appear here.', 'Здесь появятся станции, которые вы слушали.': 'Stations you have listened to will appear here.',
  'Нажмите на точку, чтобы услышать станции этого места, или на страну, чтобы увидеть её список.': 'Tap a dot to hear the stations of that place, or a country to see its list.',
  'Не удалось получить список станций. Проверьте интернет и обновите страницу.': 'Could not load the station list. Check your connection and reload the page.', 'По этим условиям станций нет. Уберите один из фильтров.': 'No stations match. Remove one of the filters.',
  'Настраиваюсь…': 'Tuning in…', 'Нажмите «Слушать»': 'Press Listen', 'Нажмите «Слушать», чтобы продолжить': 'Press Listen to continue', 'Станция молчит, ищу дальше…': 'Station is silent, searching on…',
  'Связь прервалась, подключаюсь снова…': 'Connection lost, reconnecting…', 'Эта станция играет только в файле для компьютера': 'This station plays only in the desktop file', 'Станция не отвечает': 'The station is not responding',
  'Пауза': 'Paused', 'В эфире': 'On air', 'Сёрфинг: в эфире': 'Surfing: on air', 'Буферизация…': 'Buffering…', 'Таймер сна: выключено': 'Sleep timer: turned off',
  'Избранное загружено': 'Favourites loaded', 'Этот файл не подходит': 'This file cannot be used', 'Нужен адрес, который начинается с http': 'The address must start with http', 'Нужен адрес https: браузер не пропустит http': 'An https address is needed: the browser blocks http',
  'Вышла версия {0}. ': 'Version {0} is out. ', 'Обновите страницу.': 'Reload the page.', 'Скачайте в чате проекта файл radio-serfer-v{0}.html.': 'Download the file radio-serfer-v{0}.html from the site.',
  'место отмечено на карте': 'marked on the map', 'точного места в каталоге нет, показана страна': 'the catalogue has no exact place, showing the country', 'На карте {0} самых популярных станций с известным местом.': 'The map shows the {0} most popular stations with a known place.',
  'Загружаю точки…': 'Loading dots…', 'По этим условиям нет станций с известным местом.': 'No matching stations have a known place.', 'Не удалось загрузить точки. Откройте карту ещё раз.': 'Could not load the dots. Open the map again.',
  '{0}: загружаю станции…': '{0}: loading stations…', '{0}: станции страны в списке под картой.': '{0}: its stations are listed below the map.', '{0}: по этим условиям станций нет.': '{0}: no matching stations.'
};
const T = (ru, ...a) => (LANG === 'en' ? EN[ru] ?? ru : ru).replace(/\{(\d)\}/g, (_, i) => a[i]);

document.documentElement.lang = LANG;
if (LANG === 'en') {
  const put = s => { const k = s.trim(); return k in EN ? s.replace(k, () => EN[k]) : s; };
  const walk = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) if (!/^(SCRIPT|STYLE)$/.test(walk.currentNode.parentNode.nodeName)) walk.currentNode.data = put(walk.currentNode.data);
  for (const a of ['aria-label', 'title', 'placeholder', 'content']) for (const e of document.querySelectorAll(`[${a}]`)) e.setAttribute(a, put(e.getAttribute(a)));
  document.querySelector('link[rel=manifest]')?.setAttribute('href', 'manifest-en.webmanifest');
}
{
  const b = document.getElementById('ui'), to = LANG === 'en' ? 'ru' : 'en';
  b.textContent = to.toUpperCase(); b.lang = to; b.setAttribute('aria-label', to === 'en' ? 'Switch to English' : 'Переключить на русский');
  b.onclick = () => {
    try { localStorage.setItem('radio.ui', JSON.stringify(to)); } catch {}
    const u = new URL(location.href); u.searchParams.delete('lang'); if (u.href === location.href) location.reload(); else location.replace(u);
  };
}
