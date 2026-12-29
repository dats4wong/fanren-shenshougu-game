/* 内嵌 SVG 国风水墨画卷 + Seedream 5.5 精绘立绘（内嵌位图优先、SVG 兜底，零外链、零 CDN） */
(function (root) {
  'use strict';
  const FRX = root.FRX = root.FRX || {};
  FRX.UIArt = FRX.UIArt || {};

  function defs(idSuffix) {
    const s = idSuffix || 'x';
    return `
    <defs>
      <linearGradient id="sky_${s}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#e9e0ca"/><stop offset="55%" stop-color="#f3ecda"/><stop offset="100%" stop-color="#e5dcc4"/>
      </linearGradient>
      <linearGradient id="far_${s}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#9aa79e" stop-opacity="0.58"/><stop offset="100%" stop-color="#d7d3c2" stop-opacity="0.12"/>
      </linearGradient>
      <linearGradient id="mid_${s}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#5f7370" stop-opacity="0.72"/><stop offset="100%" stop-color="#a8b0a1" stop-opacity="0.35"/>
      </linearGradient>
      <linearGradient id="near_${s}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#2f4442"/><stop offset="100%" stop-color="#48584f"/>
      </linearGradient>
      <radialGradient id="sun_${s}" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#e8b88a" stop-opacity="0.55"/><stop offset="100%" stop-color="#e8b88a" stop-opacity="0"/>
      </radialGradient>
      <filter id="rough_${s}" x="-10%" y="-10%" width="120%" height="120%">
        <feTurbulence type="fractalNoise" baseFrequency="0.018" numOctaves="3" result="noise"/>
        <feDisplacementMap in="SourceGraphic" in2="noise" scale="7" xChannelSelector="R" yChannelSelector="G"/>
      </filter>
    </defs>`;
  }

  function trees(x, y, scale, dark) {
    const c = dark ? '#283d39' : '#3c5350';
    return `<g transform="translate(${x},${y}) scale(${scale})" opacity="0.92">
      <path d="M0,0 L-3,-46 L3,-46 Z" fill="#342b22"/>
      <path d="M0,-42 C-22,-40 -26,-26 -24,-22 C-12,-24 -6,-20 0,-18 C8,-22 16,-22 25,-20 C28,-28 20,-42 0,-42Z" fill="${c}"/>
      <path d="M-4,-58 C-20,-56 -25,-44 -22,-39 C-10,-41 8,-41 22,-38 C25,-48 14,-58 -4,-58Z" fill="${c}" opacity="0.85"/>
      <path d="M-1,-70 C-14,-69 -17,-60 -14,-56 C-4,-58 6,-58 15,-56 C17,-64 9,-71 -1,-70Z" fill="${c}" opacity="0.72"/>
    </g>`;
  }

  function pavilion(x, y, scale, wall, roof, windows) {
    return `<g transform="translate(${x},${y}) scale(${scale})">
      <rect x="-48" y="-46" width="96" height="46" fill="${wall}" opacity="0.9"/>
      <rect x="-52" y="0" width="104" height="6" fill="#5b4b39"/>
      <rect x="-42" y="-44" width="4" height="44" fill="#4a3a2c"/><rect x="38" y="-44" width="4" height="44" fill="#4a3a2c"/>
      <path d="M-76,-44 Q-42,-48 -24,-68 L24,-68 Q42,-48 76,-44 Q50,-36 0,-38 Q-50,-36 -76,-44Z" fill="${roof}"/>
      <path d="M-20,-68 L0,-78 L20,-68" fill="none" stroke="${roof}" stroke-width="4" stroke-linecap="round"/>
      ${windows ? '<rect x="-26" y="-34" width="20" height="24" fill="#e5b96e" opacity="0.55"/><rect x="8" y="-34" width="20" height="24" fill="#e5b96e" opacity="0.45"/>' : '<rect x="-16" y="-32" width="32" height="32" fill="#4f4133" opacity="0.65"/>'}
      <path d="M-60,-40 Q-40,-44 -22,-63" fill="none" stroke="#22292a" stroke-width="1.5" opacity="0.4"/>
    </g>`;
  }

  function smoke(x, y) {
    return `<path d="M${x},${y} Q${x - 8},${y - 24} ${x + 6},${y - 42} T${x + 2},${y - 80} T${x + 22},${y - 118}" fill="none" stroke="#f8f3e7" stroke-width="12" stroke-linecap="round" opacity="0.42"/>`;
  }

  function sceneSVG(kind, opts) {
    opts = opts || {};
    const id = (kind || 'valley') + '_' + Math.floor(Math.random() * 1000);
    const bg = (content, baseFill) => `<svg class="scene-svg" viewBox="0 0 960 456" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">${defs(id)}<rect width="960" height="456" fill="${baseFill || ('url(#sky_' + id + ')')}"/>${content}</svg>`;

    switch (kind) {
      case 'interior':
        return bg(`
          <rect width="960" height="456" fill="#3a2d22"/>
          <rect x="60" y="30" width="840" height="380" fill="#5c4733" stroke="#2e2218" stroke-width="10"/>
          <rect x="370" y="58" width="220" height="170" fill="#cbbba0" opacity="0.35" stroke="#2b2016" stroke-width="8"/>
          <g stroke="#2b2016" stroke-width="4" opacity="0.6">
            <line x1="425" y1="58" x2="425" y2="228"/><line x1="480" y1="58" x2="480" y2="228"/><line x1="535" y1="58" x2="535" y2="228"/>
            <line x1="370" y1="114" x2="590" y2="114"/><line x1="370" y1="170" x2="590" y2="170"/>
          </g>
          <rect x="110" y="80" width="160" height="270" fill="#3d2f23" stroke="#261b12" stroke-width="4"/>
          <g fill="#7e5b3c"><rect x="122" y="104" width="36" height="24"/><rect x="168" y="100" width="32" height="28"/><rect x="210" y="108" width="40" height="20"/><rect x="126" y="150" width="42" height="24"/><rect x="180" y="146" width="50" height="28"/></g>
          <rect x="670" y="78" width="170" height="250" fill="#32271d" stroke="#221810" stroke-width="4"/>
          <ellipse cx="755" cy="112" rx="38" ry="42" fill="#5e1e17" opacity="0.8"/><ellipse cx="755" cy="110" rx="26" ry="30" fill="#9e3022" opacity="0.45"/>
          <!-- 后屋方桌与烛台 -->
          <ellipse cx="480" cy="372" rx="175" ry="34" fill="#1e160f" opacity="0.55"/>
          <path d="M330,340 L630,340 L650,358 L310,358 Z" fill="#7b5b3d"/><rect x="350" y="358" width="16" height="56" fill="#4e3826"/><rect x="596" y="358" width="16" height="56" fill="#4e3826"/>
          <rect x="474" y="292" width="8" height="48" fill="#8a6b3d"/><ellipse cx="478" cy="284" rx="9" ry="16" fill="#f7c969"/><ellipse cx="478" cy="286" rx="4" ry="9" fill="#fff5d0"/>
          <circle cx="478" cy="286" r="75" fill="url(#sun_${id})"/>
          <ellipse cx="395" cy="334" rx="22" ry="8" fill="#4c3c2c"/><ellipse cx="560" cy="332" rx="16" ry="10" fill="#e8e0cd"/>
        `, '#3a2d22');

      case 'war':
      case 'night':
        {
          const isNight = kind === 'night';
          return bg(`
          <rect width="960" height="456" fill="${isNight ? '#222d3b' : '#5d4a3e'}"/>
          <circle cx="740" cy="92" r="120" fill="url(#sun_${id})" opacity="${isNight ? 0.3 : 1}"/>
          <path d="M0,250 L120,150 L230,190 L370,110 L520,180 L670,130 L810,170 L960,120 L960,456 L0,456Z" fill="${isNight ? '#17212b' : '#2c2a28'}" opacity="0.85"/>
          <path d="M0,300 L180,240 L360,280 L560,220 L760,270 L960,230 L960,456 L0,456Z" fill="#2a332e" opacity="0.9"/>
          ${pavilion(620, 255, 1.5, '#3a2b23', isNight ? '#1d1917' : '#221b18', true)}
          <!-- 烽烟火光 -->
          <ellipse cx="230" cy="335" rx="90" ry="50" fill="#d95b28" opacity="0.22"/>
          <path d="M205,348 Q215,305 230,290 Q248,318 252,348Z" fill="#e0782f" opacity="0.85"/>
          <path d="M218,348 Q225,325 232,314 Q240,328 243,348Z" fill="#f8c766"/>
          <path d="M215,285 Q195,225 240,190 Q265,150 250,105 Q300,150 285,205 Q270,250 245,290Z" fill="#3b3733" opacity="0.35" filter="url(#rough_${id})"/>
          <!-- 旌旗 -->
          <line x1="430" y1="400" x2="430" y2="240" stroke="#1c1714" stroke-width="4"/>
          <path d="M432,246 Q470,235 505,252 L498,292 Q465,278 432,286Z" fill="${isNight ? '#6d221b' : '#8e2a20'}"/>
          <line x1="740" y1="410" x2="740" y2="260" stroke="#1c1714" stroke-width="3.5"/>
          <path d="M742,264 Q775,256 805,270 L798,304 Q770,292 742,300Z" fill="#2b2926"/>
          <path d="M0,380 Q220,355 480,382 T960,368 L960,456 L0,456Z" fill="#3b362c"/>
          `, isNight ? '#222d3b' : '#5d4a3e');
        }

      case 'sect':
        return bg(`
          <circle cx="220" cy="90" r="110" fill="url(#sun_${id})"/>
          <g filter="url(#rough_${id})">
            <path d="M0,230 L110,105 L205,165 L325,62 L430,145 L560,80 L690,155 L815,70 L960,180 L960,456 L0,456Z" fill="url(#far_${id})"/>
            <path d="M0,290 L130,205 L255,250 L395,155 L525,215 L660,175 L790,240 L900,190 L960,225 L960,456 L0,456Z" fill="url(#mid_${id})"/>
          </g>
          <!-- 云中长阶 -->
          <path d="M430,365 L500,365 L615,222 L565,222 Z" fill="#cfc5ae" opacity="0.9"/>
          <g stroke="#8d816b" stroke-width="2">${Array.from({ length: 16 }, (_, i) => `<line x1="${430 + i * 8}" y1="${365 - i * 9}" x2="${500 + i * 7}" y2="${365 - i * 9}"/>`).join('')}</g>
          ${pavilion(585, 225, 1.85, '#e3d8c2', '#253536', true)}
          ${pavilion(415, 330, 1.25, '#d8ccb3', '#2b393a', true)}
          ${pavilion(745, 340, 1.15, '#d8ccb3', '#2b393a', false)}
          ${trees(120, 380, 1.5, true)}${trees(75, 396, 1.2, true)}${trees(230, 395, 1.1, false)}
          ${trees(840, 370, 1.4, true)}${trees(905, 392, 1.2, true)}
          <path d="M0,386 Q180,350 380,372 T960,360 L960,456 L0,456Z" fill="url(#near_${id})"/>
          <g fill="#ffffff" opacity="0.55"><circle cx="170" cy="80" r="2"/><circle cx="182" cy="76" r="2"/><circle cx="194" cy="81" r="1.6"/></g>
        `);

      case 'town':
        return bg(`
          <path d="M0,230 Q200,180 380,220 T960,210 L960,456 L0,456Z" fill="#c7c5b4" opacity="0.5"/>
          <!-- 牌坊与长街屋舍 -->
          ${pavilion(150, 340, 1.35, '#e5dac4', '#2c3a3b', false)}
          ${pavilion(310, 330, 1.45, '#efe5d1', '#364649', true)}
          ${pavilion(470, 345, 1.65, '#efe5d1', '#2a3839', true)}
          ${pavilion(645, 332, 1.5, '#e5dac4', '#3c484a', true)}
          ${pavilion(810, 340, 1.3, '#efe5d1', '#2f3c3d', false)}
          <!-- 长街 -->
          <path d="M80,456 L260,338 L700,338 L900,456Z" fill="#d8ceb7"/>
          <path d="M260,338 L150,456 M330,338 L280,456 M400,338 L410,456 M470,338 L545,456 M540,338 L680,456 M610,338 L815,456" stroke="#b7ab92" stroke-width="1.5" opacity="0.6"/>
          ${smoke(330, 250)}
          <!-- 酒旗 -->
          <line x1="548" y1="345" x2="548" y2="235" stroke="#3e2d20" stroke-width="4"/>
          <path d="M550,240 L598,246 L592,290 L550,284Z" fill="#e9e2ce" stroke="#5d4b38"/>
          <text x="573" y="273" font-size="20" text-anchor="middle" fill="#8e2c22" font-family="serif">茶</text>
          ${trees(70, 380, 1.35, true)}${trees(905, 385, 1.3, true)}
          <!-- 灯笼 -->
          <circle cx="442" cy="305" r="8" fill="#b33a29"/><circle cx="505" cy="305" r="8" fill="#b33a29"/>
        `);

      case 'village':
        return bg(`
          <g filter="url(#rough_${id})">
            <path d="M0,250 Q150,110 300,190 Q460,95 620,185 Q780,120 960,205 L960,456 L0,456Z" fill="url(#far_${id})"/>
          </g>
          <!-- 清浅溪流 -->
          <path d="M520,310 Q600,340 540,380 T700,456 L820,456 Q660,390 700,365 T640,308Z" fill="#b9c8c4" opacity="0.75"/>
          <!-- 茅屋 -->
          <g transform="translate(280,335)">
            <rect x="-52" y="-36" width="104" height="38" fill="#dccaa6"/>
            <path d="M-68,-30 Q-35,-72 0,-74 Q35,-72 68,-30 Q35,-22 0,-25 Q-35,-22 -68,-30Z" fill="#9c875c"/>
            <rect x="-12" y="-24" width="24" height="26" fill="#574634"/>
            ${smoke(32, -60)}
          </g>
          ${pavilion(470, 320, 0.95, '#d9c69f', '#7d6b48', false)}
          <!-- 村口老槐树 -->
          <path d="M765,362 Q755,310 768,268 L782,268 Q780,318 786,362Z" fill="#4c3d2b"/>
          <circle cx="772" cy="248" r="48" fill="#465c4a" opacity="0.88"/>
          <circle cx="738" cy="265" r="32" fill="#516b55" opacity="0.8"/>
          <circle cx="808" cy="264" r="34" fill="#3f5643" opacity="0.85"/>
          ${trees(120, 380, 1.2, false)}${trees(155, 392, 1.0, true)}
          <path d="M0,385 Q220,370 430,392 T960,382 L960,456 L0,456Z" fill="#65745a"/>
          <!-- 田间垄畦 -->
          <g stroke="#46523f" stroke-width="2" opacity="0.55"><path d="M60,408 Q160,402 250,412"/><path d="M55,424 Q155,418 255,428"/><path d="M50,440 Q150,434 265,444"/></g>
        `);

      case 'manor_interior':
        return bg(`
          <!-- 墨府内室暖阁：木地板、朱柱、山水屏风、锦帐床榻、矮几暖炉 -->
          <rect x="0" y="0" width="960" height="290" fill="#d9cbb2"/>
          <rect x="0" y="290" width="960" height="166" fill="#8f795f"/>
          ${Array.from({ length: 9 }, (_, i) => `<path d="M${i * 115},290 L${i * 125 - 30},456" stroke="#755f47" stroke-width="2" opacity="0.45"/>`).join('')}
          <!-- 两侧朱漆立柱与梁枋 -->
          <rect x="64" y="0" width="24" height="312" fill="#6b2b24"/><rect x="872" y="0" width="24" height="312" fill="#6b2b24"/>
          <rect x="0" y="22" width="960" height="14" fill="#59392b"/>
          <!-- 左侧花窗暖光 -->
          <g transform="translate(118,66)">
            <rect x="0" y="0" width="150" height="142" fill="#f5e3b5" stroke="#5d4332" stroke-width="5"/>
            ${[30, 60, 90, 120].map(x => `<line x1="${x}" y1="0" x2="${x}" y2="142" stroke="#6e503b" stroke-width="2.5"/>`).join('')}
            ${[35, 70, 105].map(y => `<line x1="0" y1="${y}" x2="150" y2="${y}" stroke="#6e503b" stroke-width="2.5"/>`).join('')}
          </g>
          <path d="M130,208 L310,290 L420,290 L210,208Z" fill="#f7e8c4" opacity="0.25"/>
          <!-- 正中山水屏风 -->
          <g transform="translate(345,84)">
            <rect x="-10" y="-10" width="290" height="192" fill="#4f3b2c"/>
            <rect x="0" y="0" width="270" height="172" fill="#ece2cb"/>
            <path d="M0,122 Q50,58 98,112 Q152,40 204,108 Q238,74 270,104 L270,172 L0,172Z" fill="#8c9a8f" opacity="0.65"/>
            <path d="M0,138 Q70,96 140,132 T270,126 L270,172 L0,172Z" fill="#5d6d62" opacity="0.6"/>
            <circle cx="214" cy="34" r="13" fill="#c4865c" opacity="0.7"/>
            <line x1="90" y1="0" x2="90" y2="172" stroke="#4f3b2c" stroke-width="4"/><line x1="180" y1="0" x2="180" y2="172" stroke="#4f3b2c" stroke-width="4"/>
          </g>
          <!-- 右侧锦帐床榻 -->
          <g transform="translate(652,132)">
            <rect x="-18" y="-12" width="246" height="20" fill="#53392b"/>
            <path d="M-8,8 Q30,70 24,128 L-8,128Z" fill="#7c3c3e" opacity="0.85"/>
            <path d="M218,8 Q182,70 186,128 L218,128Z" fill="#7c3c3e" opacity="0.85"/>
            <rect x="0" y="92" width="210" height="40" fill="#6b4535"/>
            <rect x="8" y="74" width="194" height="24" rx="6" fill="#e6d6b8"/>
            <ellipse cx="172" cy="80" rx="26" ry="12" fill="#b33a31"/>
          </g>
          <!-- 中央矮几与暖炉茶具 -->
          <g transform="translate(470,328)">
            <ellipse cx="0" cy="28" rx="88" ry="18" fill="#5d4634" opacity="0.4"/>
            <rect x="-70" y="-4" width="140" height="14" rx="3" fill="#5a3d2e"/>
            <rect x="-58" y="10" width="10" height="24" fill="#473024"/><rect x="48" y="10" width="10" height="24" fill="#473024"/>
            <ellipse cx="-22" cy="-6" rx="13" ry="8" fill="#b98b52"/><path d="M-34,-8 L-10,-8" stroke="#e7c98b" stroke-width="2"/>
            <rect x="16" y="-14" width="24" height="14" rx="4" fill="#d9cbb0"/><path d="M40,-10 Q50,-10 46,-2" stroke="#d9cbb0" stroke-width="3" fill="none"/>
          </g>
          <!-- 铜暖炉 -->
          <g transform="translate(300,340)">
            <ellipse cx="0" cy="20" rx="28" ry="7" fill="#4b3a2c" opacity="0.45"/>
            <path d="M-22,0 L-18,20 L18,20 L22,0Z" fill="#7a5a36"/><ellipse cx="0" cy="0" rx="23" ry="7" fill="#a67c46"/>
            <circle cx="0" cy="-4" r="12" fill="#c9432b" opacity="0.28"/>
          </g>
          <!-- 温玉蒲团 -->
          <ellipse cx="472" cy="404" rx="62" ry="16" fill="#4f3b2b" opacity="0.35"/>
          <ellipse cx="472" cy="396" rx="58" ry="15" fill="#c9a25f" stroke="#8a6a35" stroke-width="2"/>
          <ellipse cx="472" cy="391" rx="46" ry="10" fill="#e2c78a" opacity="0.75"/>
          <g transform="translate(858,300)">
            <path d="M-18,0 L18,0 L13,30 L-13,30Z" fill="#4f7572"/><ellipse cx="0" cy="0" rx="18" ry="5" fill="#3a5856"/>
            <path d="M0,-2 Q-24,-26 -18,-42 M0,-2 Q6,-32 20,-44 M0,-2 Q-8,-22 -2,-50" stroke="#5a7d5b" stroke-width="3" fill="none"/>
          </g>
        `);

      case 'mansion':
        return bg(`
          <path d="M0,255 Q200,215 400,240 T960,230 L960,456 L0,456Z" fill="#c9c3b2" opacity="0.45"/>
          <rect x="90" y="225" width="780" height="115" fill="#d5cbb5" stroke="#5b4c3a" stroke-width="2"/>
          <path d="M70,228 L120,196 L840,196 L890,228Z" fill="#3a4446"/>
          ${pavilion(480, 245, 2.25, '#e6dac3', '#283536', true)}
          <!-- 朱门高墙 -->
          <rect x="412" y="180" width="136" height="68" fill="#7b2820" stroke="#2b1f18" stroke-width="3"/>
          <rect x="425" y="190" width="52" height="58" fill="#652019"/><rect x="483" y="190" width="52" height="58" fill="#652019"/>
          <circle cx="470" cy="220" r="4" fill="#c69b49"/><circle cx="490" cy="220" r="4" fill="#c69b49"/>
          <rect x="426" y="134" width="108" height="28" rx="3" fill="#2a2825"/>
          <text x="480" y="155" font-size="20" text-anchor="middle" fill="#e8d8b3" font-family="serif" letter-spacing="6">墨府</text>
          <!-- 石狮与灯 -->
          <ellipse cx="360" cy="258" rx="16" ry="18" fill="#a9a294"/><ellipse cx="600" cy="258" rx="16" ry="18" fill="#a9a294"/>
          <circle cx="398" cy="214" r="10" fill="#b53828"/><circle cx="562" cy="214" r="10" fill="#b53828"/>
          ${trees(140, 345, 1.25, true)}${trees(820, 345, 1.2, true)}
          <path d="M0,338 L960,338 L960,456 L0,456Z" fill="#b8ae99"/>
          <path d="M0,366 L960,366 M0,395 L960,395 M0,426 L960,426" stroke="#9c917c" stroke-width="1.5" opacity="0.5"/>
        `);

      case 'valley':
      default:
        // 神手谷山谷画卷：层叠远山、谷间溪流、药庐青瓦、百草园畦垄与后屋
        return bg(`
          <circle cx="760" cy="86" r="130" fill="url(#sun_${id})"/>
          <g filter="url(#rough_${id})">
            <path d="M0,215 L95,95 L180,160 L295,65 L410,155 L520,80 L630,165 L760,75 L865,145 L960,90 L960,456 L0,456Z" fill="url(#far_${id})"/>
            <path d="M0,285 Q110,190 225,235 Q340,150 445,232 Q560,185 690,245 Q815,175 960,235 L960,456 L0,456Z" fill="url(#mid_${id})"/>
          </g>
          <!-- 谷底薄云 -->
          <ellipse cx="340" cy="258" rx="210" ry="22" fill="#f7f2e6" opacity="0.5"/>
          <ellipse cx="760" cy="245" rx="190" ry="20" fill="#f7f2e6" opacity="0.45"/>
          <!-- 墨大夫后屋（右上方） -->
          ${pavilion(735, 220, 1.05, '#cbbfa6', '#253333', false)}
          <!-- 药庐茅屋（中部） -->
          <g transform="translate(425,280)">
            <rect x="-64" y="-42" width="128" height="44" fill="#e5d6b9"/>
            <path d="M-82,-38 Q-42,-88 0,-90 Q42,-88 82,-38 Q42,-28 0,-32 Q-42,-28 -82,-38Z" fill="#8a7b56"/>
            <rect x="-14" y="-28" width="28" height="30" fill="#4f4130"/>
            <rect x="30" y="-26" width="22" height="18" fill="#d7b676" opacity="0.65"/>
            ${smoke(38, -78)}
          </g>
          <!-- 左侧松柏林 -->
          ${trees(95, 355, 1.45, true)}${trees(148, 366, 1.2, false)}${trees(58, 376, 1.2, true)}
          <!-- 右下后山林 -->
          ${trees(875, 368, 1.4, true)}${trees(915, 385, 1.1, false)}
          <!-- 前景坡地与百草园整齐畦垄 -->
          <path d="M0,346 Q200,318 405,346 T960,332 L960,456 L0,456Z" fill="url(#near_${id})"/>
          <path d="M110,378 Q245,358 355,376 L345,432 Q215,418 95,434Z" fill="#4c4a35" opacity="0.88"/>
          <g stroke="#7f8d62" stroke-width="3" fill="none" opacity="0.9">
            <path d="M122,388 Q235,372 344,386"/><path d="M118,399 Q232,384 345,397"/><path d="M113,410 Q228,395 345,408"/><path d="M108,421 Q224,406 344,419"/>
          </g>
          <path d="M410,344 Q470,375 430,456 L505,456 Q520,380 475,342Z" fill="#b7c6c0" opacity="0.7"/>
        `);
    }
  }

  // 人物立绘（多层矢量，按角色特征与 pose 区分表情/姿态）
  const ROSTER_LOOKS = {
    hanli: { skin: '#d8b48e', robe: '#4c5f52', trim: '#2f3c33', hair: '#1f1d1b', hairStyle: 'tuft', beard: false, feature: 'young' },
    mo: { skin: '#c7aa88', robe: '#4a4f47', trim: '#262b25', hair: '#9d9c93', hairStyle: 'sage', beard: true, feature: 'old' },
    lifei: { skin: '#d5aa80', robe: '#6b3d2c', trim: '#d6b76a', hair: '#1e1b18', hairStyle: 'tail', beard: false, feature: 'hero' },
    mafu: { skin: '#dbb894', robe: '#5e4b68', trim: '#c2a25d', hair: '#2a2623', hairStyle: 'cap', beard: true, feature: 'rich' },
    sun: { skin: '#d9bc9c', robe: '#6c7b6a', trim: '#d9d2c0', hair: '#d4d2ca', hairStyle: 'sage', beard: true, feature: 'kind' },
    jinguang: { skin: '#e3c8ab', robe: '#b98d3b', trim: '#f0d488', hair: '#2b2520', hairStyle: 'cap', beard: false, feature: 'proud' },
    yanshi: { skin: '#f0ddca', robe: '#5b3556', trim: '#d6b56d', hair: '#1b1718', hairStyle: 'lady', beard: false, feature: 'lady' },
    ouyang: { skin: '#c6bfb2', robe: '#2b2d36', trim: '#706b80', hair: '#161518', hairStyle: 'sage', beard: false, feature: 'evil' }
  };

  // 统一解析精绘立绘 key：修复厉飞雨 lifeiyu→lifei 映射缺失、兼容 folk_* 与别名
  function resolvePortraitKey(keyOrUid) {
    if (!keyOrUid) return 'custom';
    let k = String(keyOrUid);
    const alias = {
      npc_hanli: 'hanli', hanli: 'hanli',
      npc_mo: 'mo', mo: 'mo', mofu: 'mo',
      npc_lifeiyu: 'lifei', npc_lifei: 'lifei', lifeiyu: 'lifei', lifei: 'lifei',
      npc_mafu: 'mafu', mafu: 'mafu',
      npc_sun: 'sun', sun: 'sun',
      npc_jinguang: 'jinguang', jinguang: 'jinguang',
      npc_yanshi: 'yanshi', yanshi: 'yanshi',
      npc_ouyang: 'ouyang', ouyang: 'ouyang',
      custom: 'custom', player: 'custom',
      zhangtie: 'zhangtie', npc_zhangtie: 'zhangtie',
      quhun: 'quhun', npc_quhun: 'quhun', tien_u: 'quhun', tienu: 'quhun',
      yuzi: 'yuzi', npc_yuzi: 'yuzi', yuzitong: 'yuzi',
      yanshi_guard: 'folk_adult',
      folk_tong: 'folk_kid', folk_kid: 'folk_kid',
      folk_liu: 'folk_adult', folk_chen: 'folk_adult', folk_qian: 'folk_adult'
    };
    if (alias[k]) return alias[k];
    if (k.indexOf('npc_') === 0 && alias[k.slice(4)]) return alias[k.slice(4)];
    if (k.indexOf('folk_') === 0) return 'folk_adult';
    const imgs = FRX.UIArt.PORTRAIT_IMGS || {};
    if (imgs[k]) return k;
    return null;
  }

  // ---- 内嵌位图加速：data URI 首次访问转 Blob 短链并后台预解码，之后每次重绘只输出约 40 字符短链 ----
  const _blobCache = typeof WeakMap !== 'undefined' ? new WeakMap() : new Map();
  const _urlCache = typeof Map !== 'undefined' ? new Map() : null;
  function fastSrc(uri) {
    if (!uri || typeof uri !== 'string' || uri.indexOf('data:image/') !== 0) return uri || '';
    if (_urlCache && _urlCache.has(uri)) return _urlCache.get(uri);
    let out = uri;
    try {
      if (typeof URL !== 'undefined' && URL.createObjectURL && typeof Blob !== 'undefined' && typeof atob === 'function') {
        const comma = uri.indexOf(',');
        const mime = (uri.slice(5, comma).split(';')[0]) || 'image/webp';
        const bin = atob(uri.slice(comma + 1));
        const arr = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        out = URL.createObjectURL(new Blob([arr], { type: mime }));
      }
    } catch (_) { out = uri; }
    if (_urlCache) _urlCache.set(uri, out);
    // 后台异步解码，切换场景/重绘时命中浏览器已解码位图
    try {
      if (typeof Image !== 'undefined') {
        const pre = new Image();
        pre.decoding = 'async';
        pre.src = out;
        if (pre.decode) pre.decode().catch(() => {});
      }
    } catch (_) {}
    return out;
  }

  function portraitSVG(keyOrUid, pose) {
    const artKey = resolvePortraitKey(keyOrUid);
    const imgs = FRX.UIArt.PORTRAIT_IMGS || {};
    if (artKey && imgs[artKey]) {
      const NAME_FALLBACK = { hanli: '韩立', mo: '墨居仁', lifei: '厉飞雨', yanshi: '严夫人', ouyang: '欧阳飞天', mafu: '马副门主', sun: '孙药师', jinguang: '金光上人', yuzi: '余子童', custom: '自创修士', zhangtie: '张铁', quhun: '曲魂', folk_kid: '农家孩童', folk_adult: '布衣村民' };
      const alt = (FRX.UIArt.PORTRAIT_NAMES && FRX.UIArt.PORTRAIT_NAMES[artKey]) || NAME_FALLBACK[artKey] || '人物';
      // pose 为 hurt/fight 时附加轻微姿态滤镜类，保持原立绘美术统一
      const cls = 'portrait-art-img' + (pose === 'hurt' ? ' pose-hurt' : (pose === 'fight' || pose === 'angry' ? ' pose-fight' : ''));
      return `<img class="${cls}" src="${fastSrc(imgs[artKey])}" alt="${alt}" decoding="async" draggable="false">`;
    }
    pose = pose || 'normal';
    let shortKey = keyOrUid || 'default';
    if (shortKey.indexOf('npc_') === 0) shortKey = shortKey.slice(4);
    const mapAlias = { npc_hanli: 'hanli', npc_mo: 'mo', npc_lifeiyu: 'lifei', lifeiyu: 'lifei', npc_mafu: 'mafu', npc_sun: 'sun', npc_jinguang: 'jinguang', npc_yanshi: 'yanshi', npc_ouyang: 'ouyang' };
    if (mapAlias[keyOrUid]) shortKey = mapAlias[keyOrUid];
    const L = ROSTER_LOOKS[shortKey] || { skin: '#dfc0a0', robe: '#52605e', trim: '#a7987a', hair: '#252220', hairStyle: 'tuft', beard: false, feature: 'young' };

    // 表情五官参数
    const isDead = pose === 'dead';
    const isAngry = pose === 'angry' || pose === 'fight';
    const isHurt = pose === 'hurt';
    const isSmile = pose === 'smile';
    const browTilt = isAngry ? 6 : (isHurt ? -4 : -1.5);
    const mouthPath = isDead ? 'M88,150 L112,150'
      : isHurt ? 'M91,153 Q100,146 109,153'
      : isSmile ? 'M90,147 Q100,156 110,147'
      : isAngry ? 'M89,151 Q100,146 111,151'
      : 'M91,149 L109,149';
    const eyeShape = isDead
      ? `<path d="M78,126 L92,124 M108,124 L122,126" stroke="#2b211a" stroke-width="3" stroke-linecap="round"/>`
      : isHurt
        ? `<path d="M79,126 Q85,129 91,127 M109,127 Q115,129 121,126" stroke="#2b211a" stroke-width="2.4" fill="none"/>`
        : `<ellipse cx="85" cy="125" rx="5.5" ry="${isAngry ? 2.6 : 3.8}" fill="#241e1a"/><ellipse cx="115" cy="125" rx="5.5" ry="${isAngry ? 2.6 : 3.8}" fill="#241e1a"/><circle cx="86.5" cy="123.8" r="1.2" fill="#fff" opacity="0.7"/><circle cx="116.5" cy="123.8" r="1.2" fill="#fff" opacity="0.7"/>`;
    const bodyShift = isHurt ? 6 : 0;
    const armFight = pose === 'fight' ? `<path d="M50,205 Q25,178 40,154 L60,165 L68,210Z" fill="${L.robe}" stroke="${L.trim}" stroke-width="2"/><circle cx="45" cy="151" r="11" fill="${L.skin}"/>` : '';

    // 发髻样式
    let hairTop = '';
    if (L.hairStyle === 'tuft') {
      hairTop = `<path d="M62,108 Q60,58 100,56 Q140,58 138,108 Q125,82 100,84 Q75,82 62,108Z" fill="${L.hair}"/><circle cx="100" cy="52" r="14" fill="${L.hair}"/><rect x="90" y="58" width="20" height="7" rx="2" fill="#8f7652"/>`;
    } else if (L.hairStyle === 'tail') {
      hairTop = `<path d="M60,110 Q58,56 100,54 Q142,56 140,110 Q128,80 100,82 Q72,80 60,110Z" fill="${L.hair}"/><path d="M98,54 Q142,22 162,52 Q158,95 142,112 Q150,74 128,56Z" fill="${L.hair}"/><rect x="88" y="50" width="24" height="8" rx="2" fill="#a88445"/>`;
    } else if (L.hairStyle === 'sage') {
      hairTop = `<path d="M60,112 Q56,60 100,58 Q144,60 140,112 Q132,86 100,86 Q68,86 60,112Z" fill="${L.hair}"/><circle cx="100" cy="54" r="15" fill="${L.hair}"/><path d="M88,45 L112,45 L108,36 L92,36 Z" fill="#5e5a4f"/>`;
    } else if (L.hairStyle === 'cap') {
      hairTop = `<path d="M62,106 Q62,60 100,58 Q138,60 138,106Z" fill="${L.hair}"/><path d="M68,72 Q100,42 132,72 L130,80 L70,80Z" fill="#242220"/><rect x="96" y="46" width="8" height="20" fill="#b08e46"/>`;
    } else if (L.hairStyle === 'lady') {
      hairTop = `<path d="M56,138 Q50,58 100,52 Q150,58 144,138 L136,142 Q136,88 100,86 Q64,88 64,142Z" fill="${L.hair}"/><ellipse cx="100" cy="48" rx="28" ry="15" fill="${L.hair}"/><line x1="78" y1="48" x2="126" y2="44" stroke="#c9a45b" stroke-width="3"/><circle cx="126" cy="44" r="5" fill="#d8b65c"/>`;
    }

    const seq = portraitSVG._seq = (portraitSVG._seq || 0) + 1;
    const robeGid = 'robeG_' + shortKey + '_' + seq, haloGid = 'haloG_' + seq;
    return `<svg viewBox="0 0 200 300" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="${robeGid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${L.robe}"/><stop offset="100%" stop-color="${shade(L.robe, -22)}"/></linearGradient>
        <radialGradient id="${haloGid}" cx="50%" cy="45%" r="50%"><stop offset="0%" stop-color="#f8f1df" stop-opacity="0.3"/><stop offset="100%" stop-color="#f8f1df" stop-opacity="0"/></radialGradient>
      </defs>
      <circle cx="100" cy="132" r="92" fill="url(#${haloGid})"/>
      <g transform="translate(0,${bodyShift})">
        <!-- 衣袍身廓 -->
        <path d="M56,172 Q100,156 144,172 Q178,206 182,292 L18,292 Q22,206 56,172Z" fill="url(#${robeGid})" stroke="${L.trim}" stroke-width="1.8"/>
        ${armFight}
        <!-- 广袖阴影与衣纹 -->
        <path d="M42,204 Q52,245 44,290 M156,204 Q148,245 158,290 M80,222 L76,288 M122,222 L126,288" stroke="${shade(L.robe, -30)}" stroke-width="2" fill="none" opacity="0.55"/>
        <!-- 交领右衽 -->
        <path d="M74,168 L122,232 L110,240 L68,178Z" fill="${L.trim}"/>
        <path d="M126,168 L82,234 L95,242 L134,178Z" fill="${shade(L.robe, 14)}" stroke="${L.trim}" stroke-width="1.2"/>
        <!-- 腰带与玉佩 -->
        <rect x="38" y="252" width="124" height="12" fill="${L.trim}" opacity="0.9"/>
        <circle cx="132" cy="272" r="7" fill="#d5e0d5" opacity="0.8"/><path d="M132,279 L132,292" stroke="#8b2c22" stroke-width="2"/>
        <!-- 颈 -->
        <path d="M85,152 L85,172 L100,182 L115,172 L115,152Z" fill="${L.skin}" stroke="${shade(L.skin, -18)}" stroke-width="1"/>
        <!-- 双耳 -->
        <ellipse cx="64" cy="126" rx="6" ry="11" fill="${L.skin}" stroke="${shade(L.skin, -18)}" stroke-width="1"/>
        <ellipse cx="136" cy="126" rx="6" ry="11" fill="${L.skin}" stroke="${shade(L.skin, -18)}" stroke-width="1"/>
        <!-- 脸 -->
        <path d="M67,104 Q67,80 100,80 Q133,80 133,104 Q133,138 116,153 Q100,162 84,153 Q67,138 67,104Z" fill="${L.skin}" stroke="${shade(L.skin, -20)}" stroke-width="1.2"/>
        ${L.feature === 'lady' ? `<circle cx="80" cy="136" r="6" fill="#d98a80" opacity="0.3"/><circle cx="120" cy="136" r="6" fill="#d98a80" opacity="0.3"/>` : ''}
        ${hairTop}
        <!-- 眉眼 -->
        <path d="M76,${114 - browTilt} Q85,${110 - browTilt * 0.4} 93,${114 + browTilt}" stroke="${L.hair}" stroke-width="2.8" fill="none" stroke-linecap="round"/>
        <path d="M107,${114 + browTilt} Q115,${110 - browTilt * 0.4} 124,${114 - browTilt}" stroke="${L.hair}" stroke-width="2.8" fill="none" stroke-linecap="round"/>
        ${eyeShape}
        <!-- 鼻与嘴 -->
        <path d="M100,127 L97,139 L103,140" stroke="${shade(L.skin, -28)}" stroke-width="1.6" fill="none" stroke-linecap="round"/>
        <path d="${mouthPath}" stroke="#7e332b" stroke-width="2.4" fill="none" stroke-linecap="round"/>
        ${L.beard ? `<path d="M83,143 Q78,182 100,192 Q122,182 117,143 Q108,158 100,158 Q92,158 83,143Z" fill="${L.hair}" opacity="0.92"/>` : ''}
        ${L.feature === 'old' ? `<path d="M75,133 L85,134 M115,134 L125,133" stroke="${shade(L.skin, -28)}" stroke-width="1" opacity="0.7"/>` : ''}
        ${isHurt ? `<path d="M112,98 L104,116" stroke="#a43226" stroke-width="2.5"/>` : ''}
      </g>
    </svg>`;
  }

  function shade(hex, amt) {
    const h = hex.replace('#', '');
    const num = parseInt(h, 16);
    let r = Math.min(255, Math.max(0, (num >> 16) + amt));
    let g = Math.min(255, Math.max(0, ((num >> 8) & 0xff) + amt));
    let b = Math.min(255, Math.max(0, (num & 0xff) + amt));
    return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
  }

  function propIconHtml(itemId, name, cat, cls) {
    const pk = FRX.UIArt.resolvePropKey ? FRX.UIArt.resolvePropKey(itemId, name, cat) : null;
    const pmap = FRX.UIArt.PROP_IMGS || {};
    if (!pk || !pmap[pk]) {
      // 少数冷门杂物用同尺寸朱砂小印章兜底，确保背包各行文字左边缘严格对齐
      const sealMap = { weapon: '兵', throw: '镖', poison: '毒', tool: '器', container: '匣', token: '令', note: '信', book: '书' };
      const ch = sealMap[cat] || '物';
      return `<span class="prop-thumb is-seal ${cls || ''}"><b>${ch}</b></span>`;
    }
    return `<span class="prop-thumb ${cls || ''}"><img src="${fastSrc(pmap[pk])}" alt="" decoding="async" draggable="false"></span>`;
  }

  function propMiniImgHtml(pk, cls, alt) {
    const pmap = FRX.UIArt.PROP_IMGS || {};
    if (!pk || !pmap[pk]) return '';
    return `<img class="prop-mini-img ${cls || ''}" src="${fastSrc(pmap[pk])}" alt="${alt || ''}" decoding="async" draggable="false">`;
  }

  function bottleIconHtml(awake, cls) {
    const pmap = FRX.UIArt.PROP_IMGS || {};
    const key = awake ? 'bottle_awake' : 'bottle_plain';
    if (!pmap[key]) return '';
    return `<span class="prop-thumb bottle-thumb ${cls || ''}"><img src="${fastSrc(pmap[key])}" alt="小绿瓶" decoding="async" draggable="false"></span>`;
  }

  function ficSealHtml(key, fallbackCh) {
    const mini = propMiniImgHtml(key, 'fic-prop-img');
    if (!mini) return `<span class="fic-seal">${fallbackCh}</span>`;
    return `<span class="fic-seal fic-seal-img">${mini}</span>`;
  }

  function propMiniImgHtml(pk, cls, alt) {
    const pmap = FRX.UIArt.PROP_IMGS || {};
    if (!pk || !pmap[pk]) return '';
    return `<img class="prop-mini-img ${cls || ''}" src="${fastSrc(pmap[pk])}" alt="${alt || ''}" decoding="async" draggable="false">`;
  }

  function bottleIconHtml(awake, cls) {
    const pmap = FRX.UIArt.PROP_IMGS || {};
    const key = awake ? 'bottle_awake' : 'bottle_plain';
    if (!pmap[key]) return '';
    return `<span class="prop-thumb bottle-thumb ${cls || ''}"><img src="${fastSrc(pmap[key])}" alt="小绿瓶" decoding="async" draggable="false"></span>`;
  }

  function ficSealHtml(key, fallbackCh) {
    const mini = propMiniImgHtml(key, 'fic-prop-img');
    if (!mini) return `<span class="fic-seal">${fallbackCh}</span>`;
    return `<span class="fic-seal fic-seal-img">${mini}</span>`;
  }

  function bottleArtHtml(awake, cls) {
    const pmap = FRX.UIArt.PROP_IMGS || {};
    const key = awake ? 'bottle_awake' : 'bottle_plain';
    if (!pmap[key]) return '';
    return `<img class="bottle-art-img ${cls || ''}" src="${fastSrc(pmap[key])}" alt="${awake ? '金文显现的小绿瓶' : '小绿瓶'}" decoding="async" draggable="false">`;
  }

  FRX.UIArt.sceneSVG = sceneSVG;
  FRX.UIArt.portraitSVG = portraitSVG;
  FRX.UIArt.resolvePortraitKey = resolvePortraitKey;
  FRX.UIArt.fastSrc = fastSrc;
  FRX.UIArt.propIconHtml = propIconHtml;
  FRX.UIArt.bottleArtHtml = bottleArtHtml;
  FRX.UIArt.propMiniImgHtml = propMiniImgHtml;
  FRX.UIArt.bottleIconHtml = bottleIconHtml;
  FRX.UIArt.ficSealHtml = ficSealHtml;
  FRX.UIArt.propMiniImgHtml = propMiniImgHtml;
  FRX.UIArt.bottleIconHtml = bottleIconHtml;
  FRX.UIArt.ficSealHtml = ficSealHtml;
})(typeof globalThis !== 'undefined' ? globalThis : this);
