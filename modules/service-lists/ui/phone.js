'use strict';
// The rows that come from the services themselves, on the phone's home screen.
(() => {
  const lists = () => mine.of['service-lists'] || {}, had = () => mine.recent.map(i => i.key);
  const skip = () => [...had(), ...gather(lists(), 'going', '', had()).map(i => i.key)];
  addModule('service-lists', {
    fetch: async () => (await call('/v1/lists')).lists,
    options: sw => [sw('lists', say('Bring in lists from my services'), say('What you watched, recommendations and charts'))],
    home: () => [[30, row(say('Keep watching from your services'), gather(lists(), 'going', '', had()))], [40, row(hotName(lists(), '', mine.region), gather(lists(), 'hot').map(own))],
      [50, row(say('Recommended for you'), gather(lists(), 'forYou', '', skip()).map(own))], [70, row(say('Watched before'), gather(lists(), 'watched', '', skip()))]],
  });
})();
