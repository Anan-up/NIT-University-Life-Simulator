// 图片只属于界面。头像加载失败时显示下层原有字标。
(function (N) {
  'use strict';
  const portrait = key => 'assets/avatars/' + key + '.svg';
  if (typeof document === 'undefined') return;
  document.addEventListener('error', event => {
    if (event.target.matches?.('img.nit-face')) event.target.remove();
  }, true);
  N.portraits = {
    player(el, gender) {
      const src = portrait(gender === '女' ? 'female' : 'male');
      if (el.querySelector('img')?.getAttribute('src') === src) return;
      const image = new Image();
      image.className = 'nit-face';
      image.alt = '';
      image.src = src;
      el.replaceChildren(gender, image);
    },
    npc(npc) {
      const {color,glyph} = npc.avatar || {};
      const tile = document.createElement('div');
      tile.className = 's4-npc-avatar';
      tile.style.backgroundColor = color || '#64748b';
      tile.textContent = glyph || npc.name?.[0] || '人';
      if (/^npc_[a-z_]+$/.test(npc.id)) {
        const img = document.createElement('img');
        img.className = 'nit-face';
        img.alt = '';
        img.setAttribute('src',portrait(npc.id));
        tile.append(img);
      }
      return tile.outerHTML;
    }
  };
})(window.NLGG);
