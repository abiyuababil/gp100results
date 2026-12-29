// Official Portrait Certificate for Gede Pangrango 100 (GP100)
// Features: Official transparent GP100 logo, Kailas Fuga, FONESPORT, TNGGP, clear category statement, clean stats, and scannable QR.
(function (global) {
  'use strict';

  const GP100_CATEGORIES = [
    { key: '7km',   label: '7KM',   elev: '+350M',    cot: '3H',  color: '#73550E', isUltra: false },
    { key: '15km',  label: '15KM',  elev: '+1,084M',  cot: '5H',  color: '#7A1220', isUltra: false },
    { key: '25km',  label: '25KM',  elev: '+2,500M',  cot: '9H',  color: '#152A9E', isUltra: false },
    { key: '50km',  label: '50KM',  elev: '+5,000M',  cot: '18H', color: '#0E7A26', isUltra: true  },
    { key: '100km', label: '100KM', elev: '+10,000M', cot: '36H', color: '#9E2219', isUltra: true  },
    { key: '150km', label: '150KM', elev: '+15,000M', cot: '54H', color: '#6E6A08', isUltra: true  }
  ];

  const assetCache = {};
  let processedGP100Logo = null;

  function loadImage(src) {
    if (assetCache[src]) return Promise.resolve(assetCache[src]);
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        assetCache[src] = img;
        resolve(img);
      };
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  // Convert official gp100-logo.jpg (white bg, black text, green/lime triangle, red pipes)
  // into a crisp transparent version with pure white lettering for dark backgrounds.
  function getTransparentGP100Logo(img) {
    if (!img) return null;
    if (processedGP100Logo) return processedGP100Logo;

    const off = document.createElement('canvas');
    off.width = img.width;
    off.height = img.height;
    const octx = off.getContext('2d');
    octx.drawImage(img, 0, 0);

    const imgData = octx.getImageData(0, 0, off.width, off.height);
    const d = imgData.data;

    for (let i = 0; i < d.length; i += 4) {
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const sat = maxC - minC;

      if (sat < 28) {
        // Grayscale pixel: white background or black GP100 / GEDE PANGRANGO ULTRA text
        const luma = (r + g + b) / 3;
        const darkness = 255 - luma;
        if (darkness < 20) {
          d[i + 3] = 0; // Transparent background
        } else {
          // Turn black lettering into crisp white with smooth anti-aliased alpha
          d[i] = 255;
          d[i + 1] = 255;
          d[i + 2] = 255;
          d[i + 3] = Math.min(255, Math.round(darkness * 1.18));
        }
      } else {
        // Colored pixel (green/lime mountain triangle or red pipes): keep vivid original color
        // Feather very pale near-white colored edge pixels smoothly
        if (minC > 220) {
          d[i + 3] = Math.max(0, Math.round((255 - minC) * 7));
        } else {
          d[i + 3] = 255;
        }
      }
    }

    octx.putImageData(imgData, 0, 0);
    processedGP100Logo = off;
    return off;
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawCoverImage(ctx, img, w, h) {
    const imgRatio = img.width / img.height;
    const canvasRatio = w / h;
    let dw, dh, dx, dy;
    if (imgRatio > canvasRatio) {
      dh = h;
      dw = h * imgRatio;
      dx = (w - dw) / 2;
      dy = 0;
    } else {
      dw = w;
      dh = w / imgRatio;
      dx = 0;
      dy = (h - dh) / 2;
    }
    ctx.drawImage(img, dx, dy, dw, dh);
  }

  function fitFontSize(ctx, text, maxWidth, startSize, minSize, fontFamily, weight) {
    let size = startSize;
    while (size > minSize) {
      ctx.font = `${weight} ${size}px ${fontFamily}`;
      if (ctx.measureText(text).width <= maxWidth) return size;
      size -= 3;
    }
    return minSize;
  }

  function drawCornerAccentBlocks(ctx, w, h) {
    ctx.save();
    ctx.fillStyle = '#C6E21B';
    const s = 24;
    // Right mid edge
    const rx = w - s;
    const ry = h * 0.48;
    ctx.fillRect(rx, ry, s, s);
    ctx.fillRect(rx - s, ry + s, s, s);
    ctx.fillRect(rx, ry + s * 2, s, s);
    ctx.globalAlpha = 0.5;
    ctx.fillRect(rx - s * 2, ry + s * 2, s, s);

    // Bottom left corner
    ctx.globalAlpha = 1;
    const by = h - s;
    ctx.fillRect(0, by, s, s);
    ctx.fillRect(s, by, s, s);
    ctx.fillRect(0, by - s, s, s);
    ctx.globalAlpha = 0.5;
    ctx.fillRect(s * 2, by - s, s, s);
    ctx.fillRect(0, by - s * 2, s, s);
    ctx.restore();
  }

  function formatGender(g) {
    if (g === 'M') return 'Male';
    if (g === 'F') return 'Female';
    return g || '-';
  }

  function formatPos(rank, total) {
    if (!rank) return '-';
    return total ? `${rank} / ${total}` : `#${rank}`;
  }

  async function renderCertificate(canvas, runner, options) {
    const opts = options || {};
    const isStory = opts.format === 'story';
    const W = isStory ? 1080 : 1240;
    const H = isStory ? 1920 : 1754;
    canvas.width = W;
    canvas.height = H;

    const ctx = canvas.getContext('2d');
    const [bgImg, gp100LogoImg, kailasImg] = await Promise.all([
      loadImage('/assets/gp100-banner.png'),
      loadImage('/assets/gp100-logo.jpg'),
      loadImage('/assets/kailas-fuga-logo.png')
    ]);

    // 1. Clean Text-Free Crater + Sulfur Steam Crop from Official GP100 Web Banner
    ctx.fillStyle = '#09150F';
    ctx.fillRect(0, 0, W, H);
    if (bgImg) {
      ctx.save();
      // Left 39% of gp100-banner.png is pure crater rim & billowing steam with zero text or icons
      const sx = 0;
      const sy = 0;
      const sw = bgImg.width * 0.39;
      const sh = bgImg.height;
      const srcRatio = sw / sh;
      const dstRatio = W / H;
      let dw, dh, dx, dy;
      if (srcRatio > dstRatio) {
        dh = H;
        dw = H * srcRatio;
        dx = (W - dw) / 2;
        dy = 0;
      } else {
        dw = W;
        dh = W / srcRatio;
        dx = 0;
        dy = (H - dh) / 2;
      }
      ctx.drawImage(bgImg, sx, sy, sw, sh, dx, dy, dw, dh);
      ctx.restore();
    }

    const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, 'rgba(7, 15, 11, 0.72)');
    bgGrad.addColorStop(0.42, 'rgba(8, 20, 14, 0.66)');
    bgGrad.addColorStop(0.75, 'rgba(6, 16, 11, 0.80)');
    bgGrad.addColorStop(1, 'rgba(5, 12, 8, 0.92)');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // 2. Top layout padding
    const padX = isStory ? 60 : 74;

    // 3. Official Side-by-Side Lockup: [GP100 stacked] | [KAILAS / FUGA stacked]
    const transparentLogo = getTransparentGP100Logo(gp100LogoImg);
    const lockupTopY = isStory ? 190 : 155;
    const lockupH = isStory ? 176 : 184;
    const dividerGap = isStory ? 28 : 34;

    // Left block: Stacked GP100 (Triangle above GP100 above GEDE|PANGRANGO|ULTRA)
    const gpBlockW = isStory ? 290 : 320;
    // Right block: Stacked Kailas (Black square icon above FUGA white wordmark)
    const kfBlockW = isStory ? 122 : 134;
    const totalLockupW = gpBlockW + dividerGap + 2 + dividerGap + kfBlockW;
    const lockupStartX = (W - totalLockupW) / 2;

    if (transparentLogo) {
      const gpCenterX = lockupStartX + gpBlockW / 2;

      // 3a. Green-lime triangle (src: 56, 26, 136, 80)
      const triSrcX = 56, triSrcY = 26, triSrcW = 136, triSrcH = 80;
      const triH = isStory ? 82 : 88;
      const triW = (triSrcW / triSrcH) * triH;
      ctx.drawImage(
        transparentLogo,
        triSrcX, triSrcY, triSrcW, triSrcH,
        gpCenterX - triW / 2, lockupTopY, triW, triH
      );

      // 3b. GP100 bold white wordmark (src: 196, 40, 260, 62)
      const wordSrcX = 196, wordSrcY = 40, wordSrcW = 260, wordSrcH = 62;
      const wordW = gpBlockW;
      const wordH = (wordSrcH / wordSrcW) * wordW;
      const wordY = lockupTopY + triH - 6;
      ctx.drawImage(
        transparentLogo,
        wordSrcX, wordSrcY, wordSrcW, wordSrcH,
        gpCenterX - wordW / 2, wordY, wordW, wordH
      );

      // 3c. GEDE | PANGRANGO | ULTRA subtitle (src: 56, 108, 400, 34)
      const subSrcX = 56, subSrcY = 108, subSrcW = 400, subSrcH = 34;
      const subW = gpBlockW;
      const subH = (subSrcH / subSrcW) * subW;
      ctx.drawImage(
        transparentLogo,
        subSrcX, subSrcY, subSrcW, subSrcH,
        gpCenterX - subW / 2, wordY + wordH - 2, subW, subH
      );
    }

    // Center thin white vertical divider line
    const divX = lockupStartX + gpBlockW + dividerGap;
    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.fillRect(divX, lockupTopY + 12, 2.5, lockupH - 20);
    ctx.restore();

    // Right block: Stacked Kailas Fuga
    if (kailasImg) {
      const kfCenterX = divX + 2.5 + dividerGap + kfBlockW / 2;

      // KAILAS black square icon (src: 460, 0, 138, 134)
      const iconSrcX = 460, iconSrcY = 0, iconSrcW = 138, iconSrcH = 134;
      const iconSize = isStory ? 110 : 118;
      const iconY = lockupTopY + 14;
      ctx.drawImage(
        kailasImg,
        iconSrcX, iconSrcY, iconSrcW, iconSrcH,
        kfCenterX - iconSize / 2, iconY, iconSize, iconSize
      );

      // FUGA white wordmark (src: 0, 0, 450, 134)
      const fugaSrcX = 0, fugaSrcY = 0, fugaSrcW = 450, fugaSrcH = 134;
      const fugaW = isStory ? 116 : 126;
      const fugaH = (fugaSrcH / fugaSrcW) * fugaW;
      ctx.drawImage(
        kailasImg,
        fugaSrcX, fugaSrcY, fugaSrcW, fugaSrcH,
        kfCenterX - fugaW / 2, iconY + iconSize + 8, fugaW, fugaH
      );
    }

    // 4. Certificate Heading (generous breathing room below logo lockup)
    const titleY = isStory ? 510 : 472;
    const label1 = runner.isFinisher ? 'Finisher ' : 'Race ';
    const label2 = runner.isFinisher ? 'Certificate' : 'Record';
    ctx.font = '400 50px "DM Sans", sans-serif';
    const w1 = ctx.measureText(label1).width;
    ctx.font = '700 50px "DM Sans", sans-serif';
    const w2 = ctx.measureText(label2).width;
    const startTitleX = W / 2 - (w1 + w2) / 2;

    ctx.textAlign = 'left';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '400 50px "DM Sans", sans-serif';
    ctx.fillText(label1, startTitleX, titleY);
    ctx.font = '700 50px "DM Sans", sans-serif';
    ctx.fillText(label2, startTitleX + w1, titleY);

    // 5. Full-width Translucent Band with Lime-Yellow Runner Name
    const bandY = titleY + 30;
    const bandH = 124;
    ctx.fillStyle = 'rgba(4, 10, 7, 0.72)';
    ctx.fillRect(0, bandY, W, bandH);
    ctx.fillStyle = 'rgba(198, 226, 27, 0.4)';
    ctx.fillRect(0, bandY, W, 2);
    ctx.fillRect(0, bandY + bandH - 2, W, 2);

    const runnerName = (runner.name || 'PARTICIPANT').toUpperCase();
    const nameSize = fitFontSize(ctx, runnerName, W - padX * 2, 76, 38, '"Barlow Condensed", sans-serif', '800');
    ctx.textAlign = 'center';
    ctx.fillStyle = '#C6E21B';
    ctx.font = `800 ${nameSize}px "Barlow Condensed", sans-serif`;
    ctx.fillText(runnerName, W / 2, bandY + 86);

    // 6. Direct Category Statement (Clear & Prominent — replaces tiny 6-button row)
    const runnerCatKey = String(runner.category || '').toLowerCase();
    const catMeta = GP100_CATEGORIES.find((c) => c.key === runnerCatKey) || {
      label: String(runner.category || '-').toUpperCase(),
      elev: '-',
      cot: '-',
      color: '#0E7A26',
      isUltra: false
    };

    const stmtY = bandY + bandH + (isStory ? 66 : 56);
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.font = '500 24px "DM Sans", sans-serif';
    const leadPhrase = runner.isFinisher
      ? 'Has successfully completed the'
      : runner.statusCode === 'DNF'
        ? 'Participated in the (Did Not Finish)'
        : 'Registered in the (Did Not Start)';
    ctx.fillText(leadPhrase, W / 2, stmtY);

    // Prominent Category Statement Line with Official Distance Highlight
    const catLineY = stmtY + 58;
    const catType = catMeta.isUltra ? 'ULTRA TRAIL CATEGORY' : 'TRAIL RUN CATEGORY';
    const statementText = `${catMeta.label} ${catType}`;
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 52px "Barlow Condensed", sans-serif';
    ctx.fillText(statementText, W / 2, catLineY);

    // Category Spec Subtitle (Elevation & COT)
    ctx.fillStyle = '#C6E21B';
    ctx.font = '600 21px "JetBrains Mono", monospace';
    ctx.fillText(`ELEVATION GAIN ${catMeta.elev}  ·  CUT-OFF TIME ${catMeta.cot}`, W / 2, catLineY + 36);

    // 7. Clean Centered Two-Column Official Result Summary Card (no confusing doodle lines)
    const cardW = W - padX * 2;
    const cardH = 264;
    const cardX = padX;
    const cardY = catLineY + (isStory ? 74 : 62);

    drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 16);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(198, 226, 27, 0.30)';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Vertical center divider inside stats card
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(W / 2, cardY + 28);
    ctx.lineTo(W / 2, cardY + cardH - 28);
    ctx.stroke();

    const statusFull = runner.statusCode === 'DNF'
      ? 'DNF (Did Not Finish)'
      : runner.statusCode === 'DNS'
        ? 'DNS (Did Not Start)'
        : 'Finisher';

    const leftRows = [
      ['BIB Number', `#${runner.bib || '-'}`],
      ['Category', catMeta.label],
      ['Gender', formatGender(runner.gender)],
      ['Age Group', runner.ageGroup || '-']
    ];
    const rightRows = [
      ['Overall Position', formatPos(runner.overallGunRank, runner.overallTotal)],
      ['Gender Position', formatPos(runner.genderGunRank, runner.genderTotal)],
      ['Age Group Position', formatPos(runner.ageGunRank, runner.ageGroupTotal)],
      ['Status', statusFull]
    ];

    const colPad = isStory ? 34 : 44;
    const leftKeyX = cardX + colPad;
    const leftColonX = leftKeyX + (isStory ? 185 : 210);
    const rightKeyX = W / 2 + colPad;
    const rightColonX = rightKeyX + (isStory ? 215 : 245);

    leftRows.forEach(([k, v], idx) => {
      const ry = cardY + 56 + idx * 54;
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.font = '500 22px "DM Sans", sans-serif';
      ctx.fillText(k, leftKeyX, ry);
      ctx.fillStyle = '#C6E21B';
      ctx.fillText(':', leftColonX, ry);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 24px "DM Sans", sans-serif';
      ctx.fillText(v, leftColonX + 20, ry);
    });

    rightRows.forEach(([k, v], idx) => {
      const ry = cardY + 56 + idx * 54;
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.font = '500 22px "DM Sans", sans-serif';
      ctx.fillText(k, rightKeyX, ry);
      ctx.fillStyle = '#C6E21B';
      ctx.fillText(':', rightColonX, ry);
      ctx.fillStyle = idx === 3 && !runner.isFinisher ? '#FCA5A5' : '#FFFFFF';
      ctx.font = '700 24px "DM Sans", sans-serif';
      ctx.fillText(v, rightColonX + 20, ry);
    });

    // 8. Finish Time Callout (Centered)
    const timeY = cardY + cardH + (isStory ? 105 : 86);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 28px "DM Sans", sans-serif';
    ctx.fillText(runner.isFinisher ? 'Finish Time (Net / Chip)' : 'Timing Status', W / 2, timeY);

    ctx.fillStyle = '#C6E21B';
    ctx.font = '800 122px "Barlow Condensed", sans-serif';
    const primaryTimeText = runner.isFinisher
      ? (runner.netTime || runner.gunTime || '--:--:--')
      : (runner.statusCode || runner.status || 'DNF');
    ctx.fillText(primaryTimeText, W / 2, timeY + 110);

    ctx.fillStyle = 'rgba(255,255,255,0.78)';
    ctx.font = '600 22px "JetBrains Mono", monospace';
    const subTimeLine = runner.isFinisher
      ? `GUN TIME ${runner.gunTime || '--:--:--'}  |  STATUS FINISHER`
      : `${runner.startTime ? 'START TIME ' + runner.startTime : 'NO START RECORDED'}  |  ${statusFull.toUpperCase()}`;
    ctx.fillText(subTimeLine, W / 2, timeY + 150);

    // Glowing lime divider
    ctx.save();
    ctx.strokeStyle = '#C6E21B';
    ctx.lineWidth = 3;
    ctx.shadowColor = '#C6E21B';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.moveTo(W / 2 - 260, timeY + 178);
    ctx.lineTo(W / 2 + 260, timeY + 178);
    ctx.stroke();
    ctx.restore();

    // 9. Bottom Verification & Organizer Footer + Scannable QR Code
    const footY = H - (isStory ? 255 : 225);
    const qrSize = 148;
    const qrX = W - padX - qrSize;
    const qrY = footY;
    const verifyUrl = `https://time.feibot.com/live-wire/scores/detail/${runner.id}`;

    drawRoundedRect(ctx, qrX - 10, qrY - 10, qrSize + 20, qrSize + 42, 8);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    if (global.GP100QR) {
      global.GP100QR.drawQRCode(ctx, verifyUrl, qrX, qrY, qrSize, '#0B1610', '#FFFFFF');
    }
    ctx.fillStyle = '#0B1610';
    ctx.textAlign = 'center';
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.fillText('VERIFY ON FEIBOT', qrX + qrSize / 2, qrY + qrSize + 22);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 34px "Barlow Condensed", sans-serif';
    ctx.fillText('#GP100ULTRA', padX, footY + 38);

    ctx.fillStyle = '#C6E21B';
    ctx.font = '700 22px "DM Sans", sans-serif';
    ctx.fillText('fonesport.id/GP100  ·  @gp100.ultra', padX, footY + 76);

    ctx.fillStyle = 'rgba(255,255,255,0.68)';
    ctx.font = '500 18px "JetBrains Mono", monospace';
    ctx.fillText(`FEIBOT SCORE #${runner.id}`, padX, footY + 114);
    ctx.fillText('CIBODAS, WEST JAVA, INDONESIA', padX, footY + 144);
  }

  global.GP100Cert = {
    renderCertificate,
    CATEGORIES: GP100_CATEGORIES
  };
})(window);
