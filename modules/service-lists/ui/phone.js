'use strict';
// The rows that come from the services themselves, on the phone's home screen.
(() => {
  const lists = () => mine.of['service-lists'] || {}, had = () => mine.recent.map(i => i.key);
  const skip = () => [...had(), ...gather(lists(), 'going', '', had()).map(i => i.key)];
  addModule('service-lists', {
    fetch: async () => (await call('/v1/lists')).lists,
    options: sw => [sw('lists', 'Bring in lists from my services', 'What you watched, recommendations and charts')],
    home: () => [[30, row('Keep watching from your services', gather(lists(), 'going', '', had()))], [40, row(hotName(lists(), '', mine.region), gather(lists(), 'hot').map(own))],
      [50, row('Recommended for you', gather(lists(), 'forYou', '', skip()).map(own))], [70, row('Watched before', gather(lists(), 'watched', '', skip()))]],
  });
})();
