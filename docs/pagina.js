/* La familia Elysium · lo que se mueve en cada página: las entradas, las notas de la pantalla,
   la fila de pantallas, los pasos de instalar y el trozo de app de la portada (uno por app). */
(() => {
  const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dos = n => String(n).padStart(2, '0');
  const reloj = s => `${dos(Math.floor(s / 60))}:${dos(Math.floor(s % 60))}`;
  const hora = d => `${dos(d.getHours())}:${dos(d.getMinutes())}`;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  /* ---------------------------------------------------------------- entradas */
  const vista = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('visto'); vista.unobserve(e.target); }
  }), { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
  $$('[data-entra]').forEach(el => vista.observe(el));

  /* ---------------------------------------------------------------- notas de la pantalla */
  $$('.hace').forEach(sec => {
    const panel = $('.panel', sec), foco = $('.foco', panel);
    const notas = $$('.nota', sec);
    const encender = n => {
      foco.style.left = n.dataset.x + '%'; foco.style.top = n.dataset.y + '%';
      foco.style.width = n.dataset.w + '%'; foco.style.height = n.dataset.h + '%';
      panel.classList.add('enfocado');
      notas.forEach(o => o.classList.toggle('activa', o === n));
    };
    const apagar = () => { panel.classList.remove('enfocado'); notas.forEach(o => o.classList.remove('activa')); };
    notas.forEach(n => {
      n.addEventListener('mouseenter', () => encender(n));
      n.addEventListener('focus', () => encender(n));
      n.addEventListener('click', () => encender(n));
      n.addEventListener('mouseleave', apagar);
      n.addEventListener('blur', apagar);
    });
  });

  /* ---------------------------------------------------------------- la fila de pantallas */
  $$('.pantallas').forEach(sec => {
    const fila = $('.fila', sec), piezas = $$('.pieza', fila);
    const nombre = $('.pie-pieza h3', sec), texto = $('.pie-pieza p', sec), cuenta = $('.pie-pieza .cuenta', sec);
    let actual = -1;
    const centrada = () => {
      const c = fila.getBoundingClientRect().left + fila.clientWidth / 2;
      let mejor = 0, dist = Infinity;
      piezas.forEach((p, i) => {
        const r = p.getBoundingClientRect(), d = Math.abs(r.left + r.width / 2 - c);
        if (d < dist) { dist = d; mejor = i; }
      });
      return mejor;
    };
    const marcar = () => {
      const i = centrada(); if (i === actual) return; actual = i;
      piezas.forEach((p, j) => { p.classList.toggle('encendida', j === i); p.setAttribute('aria-current', j === i ? 'true' : 'false'); });
      nombre.textContent = piezas[i].dataset.nombre; texto.textContent = piezas[i].dataset.texto;
      cuenta.textContent = `${i + 1} de ${piezas.length}`;
    };
    const ir = i => {
      i = Math.max(0, Math.min(piezas.length - 1, i));
      const p = piezas[i];
      fila.scrollTo({ left: p.offsetLeft - (fila.clientWidth - p.offsetWidth) / 2, behavior: reducido ? 'auto' : 'smooth' });
    };
    let marco = 0;
    fila.addEventListener('scroll', () => { cancelAnimationFrame(marco); marco = requestAnimationFrame(marcar); }, { passive: true });
    $('[data-ir="antes"]', sec).addEventListener('click', () => ir(actual - 1));
    $('[data-ir="despues"]', sec).addEventListener('click', () => ir(actual + 1));
    fila.addEventListener('keydown', e => {
      if (e.key === 'ArrowRight') { e.preventDefault(); ir(actual + 1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); ir(actual - 1); }
    });
    piezas.forEach((p, i) => p.addEventListener('click', () => { if (!movido && i !== actual) ir(i); }));
    // arrastrar con el ratón (con el dedo ya se desliza solo)
    let abajo = false, movido = false, x0 = 0, s0 = 0;
    fila.addEventListener('pointerdown', e => {
      if (e.pointerType !== 'mouse') return;
      abajo = true; movido = false; x0 = e.clientX; s0 = fila.scrollLeft;
    });
    addEventListener('pointermove', e => {
      if (!abajo) return;
      const dx = e.clientX - x0;
      if (!movido && Math.abs(dx) > 4) { movido = true; fila.classList.add('arrastrando'); }
      if (movido) fila.scrollLeft = s0 - dx;
    });
    addEventListener('pointerup', () => {
      if (!abajo) return; abajo = false;
      if (movido) { fila.classList.remove('arrastrando'); ir(centrada()); setTimeout(() => { movido = false; }, 0); }
    });
    // al cargar, la primera centrada
    requestAnimationFrame(() => { fila.scrollLeft = 0; actual = -1; marcar(); });
    addEventListener('resize', () => { actual = -1; marcar(); });
  });

  /* ---------------------------------------------------------------- pasos de instalar */
  $$('.instalar').forEach(sec => {
    const esc = $('.escenario', sec), pasos = $$('.paso', sec);
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return;
      const n = e.target.dataset.paso;
      esc.dataset.estado = n;
      pasos.forEach(p => p.classList.toggle('activo', p === e.target));
    }), { rootMargin: '-42% 0px -42% 0px' });
    pasos.forEach(p => io.observe(p));
  });

  /* ---------------------------------------------------------------- un anillo SVG */
  const anillo = (el, parte) => {
    const arco = $('.arco', el); if (!arco) return;
    const L = 2 * Math.PI * arco.r.baseVal.value;
    arco.style.strokeDasharray = L; arco.style.strokeDashoffset = L * (1 - Math.max(0, Math.min(1, parte)));
  };
  const cuandoSeVea = (el, fn) => {
    const io = new IntersectionObserver(es => { if (es[0].isIntersecting) { io.disconnect(); fn(); } }, { threshold: 0.3 });
    io.observe(el);
  };

  /* ---------------------------------------------------------------- Glaux · Foco */
  const foco = $('[data-fragmento="foco"]');
  if (foco) {
    let total = 25 * 60, quedan = total, marcha = false, ultimo = 0, sesion = 1;
    const t = $('[data-tiempo]', foco), fin = $('[data-fin]', foco), boton = $('[data-accion="empezar"]', foco);
    const ses = $('[data-sesion]', foco);
    const pintar = () => {
      t.textContent = reloj(Math.ceil(quedan));
      anillo($('.anillo', foco), quedan / total);
      const acaba = new Date(Date.now() + quedan * 1000);
      fin.textContent = quedan <= 0 ? 'Bloque hecho: 5 min de descanso' : (marcha ? `Termina a las ${hora(acaba)}` : `Si empiezas ya, acabas a las ${hora(acaba)}`);
      boton.textContent = marcha ? 'Pausar' : (quedan < total && quedan > 0 ? 'Seguir' : 'Empezar');
      ses.textContent = sesion;
    };
    const paso = ahora => {
      if (!marcha) return;
      quedan -= (ahora - ultimo) / 1000; ultimo = ahora;
      if (quedan <= 0) { quedan = 0; marcha = false; sesion = Math.min(4, sesion + 1); }
      pintar(); if (marcha) requestAnimationFrame(paso);
    };
    boton.addEventListener('click', () => {
      if (quedan <= 0) quedan = total;
      marcha = !marcha; ultimo = performance.now(); pintar(); if (marcha) requestAnimationFrame(paso);
    });
    $('[data-accion="reiniciar"]', foco).addEventListener('click', () => { marcha = false; quedan = total; pintar(); });
    $$('[data-min]', foco).forEach(b => b.addEventListener('click', () => {
      $$('[data-min]', foco).forEach(o => o.setAttribute('aria-pressed', o === b ? 'true' : 'false'));
      total = +b.dataset.min * 60; quedan = total; marcha = false; pintar();
    }));
    pintar();
    setInterval(() => { if (!marcha) pintar(); }, 15000);   // la hora de «acabas a las» sigue al reloj
  }

  /* ---------------------------------------------------------------- Ethia · Hoy */
  const hoy = $('[data-fragmento="hoy"]');
  if (hoy) {
    const lista = $('[data-lista]', hoy), entrada = $('input', hoy), lee = $('[data-lee]', hoy);
    const mayus = s => s.charAt(0).toUpperCase() + s.slice(1);
    const leer = texto => {
      let s = ' ' + texto.toLowerCase().replace(/\s+/g, ' ') + ' ';
      let hora = null, min = null, momento = null;
      const mh = s.match(/\ba las (\d{1,2})(?:[:.h](\d{2}))?\s*(?:h\b|horas\b)?/);
      if (mh) {
        const h = +mh[1], m = mh[2] ? +mh[2] : 0;
        if (h < 24 && m < 60) hora = `${dos(h)}:${dos(m)}`;
        s = s.replace(mh[0], ' ');
      }
      const md = s.match(/\b(\d{1,3})\s*(min|mins|minutos|m|h|hora|horas)\b/);
      if (md) { min = /^h/.test(md[2]) ? +md[1] * 60 : +md[1]; s = s.replace(md[0], ' '); }
      const mm = s.match(/\b(por la mañana|por la tarde|por la noche|antes de dormir)\b/);
      if (mm) { momento = mm[1].replace('por la ', ''); s = s.replace(mm[0], ' '); }
      s = s.replace(/\b(cada día|todos los días|a diario)\b/g, ' ').replace(/\s+/g, ' ').trim();
      if (!hora && momento) hora = { 'mañana': '09:00', 'tarde': '17:00', 'noche': '22:00', 'antes de dormir': '23:00' }[momento];
      return { nombre: mayus(s || 'Hábito nuevo'), min, hora };
    };
    const contar = () => {
      const todos = $$('.kh-hab', lista), hechos = todos.filter(b => b.getAttribute('aria-pressed') === 'true').length;
      const pct = todos.length ? Math.round(hechos / todos.length * 100) : 0;
      $('[data-pct]', hoy).textContent = `${pct} %`;
      const q = todos.length - hechos;
      $('[data-resumen]', hoy).textContent = `${hechos} de ${todos.length} hechos. ` + (q ? `Te ${q === 1 ? 'queda 1' : `quedan ${q}`} para cerrar el día.` : 'Día cerrado.');
      anillo($('.anillo', hoy), hechos / Math.max(1, todos.length));
    };
    const describir = () => {
      const r = leer(entrada.value);
      if (!entrada.value.trim()) { lee.textContent = 'Escribe un hábito, por ejemplo «beber agua por la mañana».'; return r; }
      lee.textContent = `Se crea «${r.nombre}»` + (r.min ? ` · ${r.min} min` : '') + (r.hora ? ` · aviso a las ${r.hora}` : ' · sin aviso');
      return r;
    };
    lista.addEventListener('click', e => {
      const b = e.target.closest('.kh-hab'); if (!b) return;
      b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') === 'true' ? 'false' : 'true'); contar();
    });
    entrada.addEventListener('input', describir);
    $('form', hoy).addEventListener('submit', e => {
      e.preventDefault();
      if (!entrada.value.trim()) return;
      const r = describir();
      const li = document.createElement('li');
      li.innerHTML = `<button type="button" class="kh-hab nuevo" aria-pressed="false"><span class="kh-ic" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 6v6l4 2"/><circle cx="12" cy="12" r="9"/></svg></span><span class="kh-txt"><b></b><small></small></span><span class="kh-check" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></span></button>`;
      $('b', li).textContent = r.nombre;
      $('small', li).textContent = [r.min ? `0 de ${r.min} min` : 'Nuevo', r.hora ? `aviso a las ${r.hora}` : null].filter(Boolean).join(' · ');
      lista.prepend(li);
      const nuevos = $$('.kh-hab.nuevo', lista); if (nuevos.length > 3) nuevos.at(-1).closest('li').remove();
      lista.scrollTop = 0;
      entrada.value = ''; describir(); contar();
    });
    describir(); contar();
  }

  /* ---------------------------------------------------------------- Nemeus · Descanso */
  const desc = $('[data-fragmento="descanso"]');
  if (desc) {
    const ejercicios = [
      { nombre: 'Trap-bar deadlift', grupo: 'Piernas / Espalda · 3×5–6', reps: '5–6 reps', antes: '118,5 kg × 6 reps', series: 3 },
      { nombre: 'Press militar', grupo: 'Hombros · 3×8–10', reps: '8–10 reps', antes: '42,5 kg × 9 reps', series: 3 },
      { nombre: 'Sentadilla búlgara', grupo: 'Piernas · 3×10', reps: '10 reps', antes: '2 × 16 kg × 10 reps', series: 3 }
    ];
    const DESCANSO = 140;
    let ej = 0, serie = 2, quedan = DESCANSO, marcha = false, ultimo = 0, enSerie = false;
    const t = $('[data-tiempo]', desc), etq = $('[data-etiqueta]', desc), donde = $('[data-donde]', desc);
    const mandos = $('[data-mandos]', desc), hecha = $('[data-hecha]', desc), pausa = $('[data-accion="pausa"] i', desc);
    const barras = $$('.nd-barras i', desc);
    const pintar = () => {
      const e = ejercicios[ej];
      donde.textContent = `Ejercicio ${ej + 1} de 8 · serie ${serie} de ${e.series}`;
      $('[data-nombre]', desc).textContent = e.nombre; $('[data-grupo]', desc).textContent = e.grupo;
      $('[data-sig]', desc).textContent = `Siguiente · serie ${serie} · ${e.reps}`;
      $('[data-antes]', desc).textContent = `Última vez: ${e.antes}`;
      barras.forEach((b, i) => { b.className = i < ej ? 'hecha' : (i === ej ? 'ahora' : ''); });
      if (enSerie) {
        etq.textContent = 'TU SERIE'; t.textContent = `${serie}/${e.series}`; anillo($('.anillo', desc), 1);
        mandos.hidden = true; hecha.hidden = false;
      } else {
        etq.textContent = marcha ? 'DESCANSO' : 'EN PAUSA'; t.textContent = reloj(Math.ceil(quedan));
        anillo($('.anillo', desc), quedan / DESCANSO); mandos.hidden = false; hecha.hidden = true;
        pausa.textContent = marcha ? 'II' : '▶';
        $('[data-accion="pausa"]', desc).lastChild.textContent = marcha ? 'Pausar' : 'Seguir';
      }
    };
    const paso = ahora => {
      if (!marcha) return;
      quedan -= (ahora - ultimo) / 1000; ultimo = ahora;
      if (quedan <= 0) { quedan = 0; marcha = false; enSerie = true; }
      pintar(); if (marcha) requestAnimationFrame(paso);
    };
    const arrancar = () => { marcha = true; ultimo = performance.now(); requestAnimationFrame(paso); };
    desc.addEventListener('click', e => {
      const a = e.target.closest('[data-accion]')?.dataset.accion; if (!a) return;
      if (a === 'pausa') { if (marcha) marcha = false; else arrancar(); }
      if (a === 'menos') quedan = Math.max(1, quedan - 15);
      if (a === 'mas') quedan = Math.min(600, quedan + 15);
      if (a === 'saltar') { quedan = 0; marcha = false; enSerie = true; }
      pintar();
    });
    hecha.addEventListener('click', () => {
      const e = ejercicios[ej];
      if (serie < e.series) serie++; else { ej = (ej + 1) % ejercicios.length; serie = 1; }
      enSerie = false; quedan = DESCANSO; arrancar(); pintar();
    });
    pintar();
    cuandoSeVea(desc, () => { arrancar(); pintar(); });
  }

  /* ---------------------------------------------------------------- Argeus · Visor */
  const visor = $('[data-fragmento="visor"]');
  if (visor) {
    const looks = {
      peliculas: [
        { id: 'natural', nombre: 'Natural', filtro: 'none', dice: 'Lo que ve la cámara, sin tocar.' },
        { id: 'atica200', nombre: 'Ática 200', filtro: 'sepia(.22) saturate(1.12) contrast(1.04) brightness(1.03)', dice: 'Negativo de todos los días: pieles cálidas, sombras suaves.' },
        { id: 'egeo400', nombre: 'Egeo 400', filtro: 'saturate(1.35) contrast(1.1) hue-rotate(-10deg) brightness(1.02)', dice: 'Azules de mar y sombras frías: para la playa y los días claros.' },
        { id: 'ceres100', nombre: 'Ceres 100', filtro: 'saturate(.92) contrast(.96) brightness(1.04) sepia(.08)', dice: 'Revelado del natural: grano fino, colores de verdad.' }
      ],
      camaras: [
        { id: 'agata', nombre: 'Ágata 2 MP', filtro: 'contrast(1.22) saturate(.85) brightness(1.06) hue-rotate(8deg)', dice: 'Compacta de bolsillo: azules fríos, flash duro y la fecha naranja.' },
        { id: 'cinta90', nombre: 'Cinta 90', filtro: 'saturate(1.6) contrast(.88) brightness(1.08) blur(.6px)', dice: 'Videocámara de cinta: color corrido, líneas de tele y «PLAY».' },
        { id: 'perla', nombre: 'Perla Instant', filtro: 'contrast(.86) saturate(.85) brightness(1.1) sepia(.12)', dice: 'Instantánea: suave, poco contraste y su marco blanco.' },
        { id: 'bronce', nombre: 'Bronce B/N', filtro: 'grayscale(1) contrast(1.35) brightness(1.02)', dice: 'Blanco y negro de compacta con flash: duro y con grano.' }
      ]
    };
    const caja = $('.iv-visor', visor), img = $('img', caja), chips = $('[data-chips]', visor), lee = $('[data-lee]', visor);
    const f = new Date(); $('[data-fecha]', visor).textContent = `'${String(f.getFullYear()).slice(2)} ${dos(f.getMonth() + 1)} ${dos(f.getDate())}`;
    let tipo = 'peliculas';
    const elegir = l => {
      img.style.filter = l.filtro; caja.dataset.camara = l.id;
      $$('.chip', chips).forEach(c => c.setAttribute('aria-pressed', c.dataset.id === l.id ? 'true' : 'false'));
      lee.textContent = `${l.nombre} · ${l.dice}`;
    };
    const llenar = () => {
      chips.innerHTML = '';
      looks[tipo].forEach(l => {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.dataset.id = l.id; b.textContent = l.nombre;
        b.setAttribute('aria-pressed', 'false'); b.addEventListener('click', () => elegir(l)); chips.append(b);
      });
      elegir(looks[tipo][tipo === 'peliculas' ? 1 : 0]);
    };
    $$('[data-tipo]', visor).forEach(b => b.addEventListener('click', () => {
      tipo = b.dataset.tipo; $$('[data-tipo]', visor).forEach(o => o.setAttribute('aria-pressed', o === b ? 'true' : 'false')); llenar();
    }));
    llenar();
  }

  /* ---------------------------------------------------------------- Elysium · Lo que suena */
  const suena = $('[data-fragmento="suena"]');
  if (suena) {
    const temas = [
      { titulo: 'Columnas de luz', artista: 'Ágora Norte', dura: 227, color: '#e9c46a' },
      { titulo: 'Ciudad de cristal', artista: 'Alex', dura: 194, color: '#6fd3d3' },
      { titulo: 'Marea de mármol', artista: 'Pórtico', dura: 251, color: '#f2704f' }
    ];
    let i = 0, pos = 83, marcha = true, ultimo = performance.now();
    const barra = $('.es-barra', suena), play = $('.es-play', suena);
    const pintar = () => {
      const t = temas[i];
      $('[data-titulo]', suena).textContent = t.titulo; $('[data-artista]', suena).textContent = t.artista;
      $('[data-pos]', suena).textContent = `${Math.floor(pos / 60)}:${dos(Math.floor(pos % 60))}`;
      $('[data-dura]', suena).textContent = `${Math.floor(t.dura / 60)}:${dos(t.dura % 60)}`;
      barra.style.setProperty('--p', (pos / t.dura * 100) + '%');
      barra.setAttribute('aria-valuenow', Math.round(pos)); barra.setAttribute('aria-valuemax', t.dura);
      barra.setAttribute('aria-valuetext', `${Math.floor(pos / 60)} min ${Math.floor(pos % 60)} s de ${Math.floor(t.dura / 60)} min ${t.dura % 60} s`);
      $('.es-banda', suena).setAttribute('fill', t.color);
      play.innerHTML = marcha
        ? '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>'
        : '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5z"/></svg>';
      play.setAttribute('aria-label', marcha ? 'Pausar en el PC' : 'Reproducir en el PC');
    };
    const cambiar = d => { i = (i + d + temas.length) % temas.length; pos = 0; pintar(); };
    const latido = ahora => {
      if (marcha) { pos += (ahora - ultimo) / 1000; if (pos >= temas[i].dura) cambiar(1); }
      ultimo = ahora; pintar(); requestAnimationFrame(latido);
    };
    play.addEventListener('click', () => { marcha = !marcha; pintar(); });
    $('[data-accion="antes"]', suena).addEventListener('click', () => (pos > 3 ? (pos = 0, pintar()) : cambiar(-1)));
    $('[data-accion="despues"]', suena).addEventListener('click', () => cambiar(1));
    const mover = e => { const r = barra.getBoundingClientRect(); pos = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * temas[i].dura; pintar(); };
    barra.addEventListener('click', mover);
    barra.addEventListener('keydown', e => {
      if (e.key === 'ArrowRight') { pos = Math.min(temas[i].dura - 1, pos + 5); e.preventDefault(); }
      if (e.key === 'ArrowLeft') { pos = Math.max(0, pos - 5); e.preventDefault(); }
      pintar();
    });
    const vol = $('input[type="range"]', suena), volN = $('[data-vol]', suena);
    vol.addEventListener('input', () => { volN.textContent = vol.value; });
    pintar(); requestAnimationFrame(latido);
  }

  /* ---------------------------------------------------------------- Graphis · Hoja */
  const hoja = $('[data-fragmento="lienzo"]');
  if (hoja) {
    // Lo que hace cada herramienta. El color sale del botón (data-color), para tenerlo en un solo sitio.
    const HERR = {
      pluma: { nombre: 'Pluma', ancho: 2.6, op: 1, dice: 'el trazo se afina cuando vas deprisa, como la tinta.' },
      lapiz: { nombre: 'Lápiz', ancho: 1.5, op: .8, dice: 'fino y gris, para bocetos y apuntes rápidos.' },
      pincel: { nombre: 'Pincel', ancho: 10, op: .9, dice: 'ancho y suave; con un lápiz de pantalla, apretar lo carga más.' },
      caligrafia: { nombre: 'Caligrafía', ancho: 7, op: 1, dice: 'punta plana: gruesa en un sentido y fina en el otro.' },
      rotulador: { nombre: 'Rotulador', ancho: 4, op: 1, dice: 'firme y del mismo grosor de principio a fin.' },
      subrayador: { nombre: 'Subrayador', ancho: 18, op: .45, mezcla: 'multiply', dice: 'ancho y transparente, para marcar lo importante.' },
      goma: { nombre: 'Goma', ancho: 22, op: 1, dice: 'borra lo que toques.' }
    };
    const W = 400, H = 300;                       // todo se dibuja en una hoja de 400 × 300 y se escala
    const caja = $('.gl-hoja', hoja), lienzo = $('[data-hoja]', hoja), capa = $('[data-trazo]', hoja), lee = $('[data-lee]', hoja);
    const c1 = lienzo.getContext('2d'), c2 = capa.getContext('2d');
    const botones = $$('[data-herr]', hoja);
    botones.forEach(b => { HERR[b.dataset.herr].color = b.dataset.color || '#000'; });
    let herr = 'pluma', atras = [], trazo = null, dedo = null, muestra = null, ancho = 0;

    const limpiar = c => { c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, c.canvas.width, c.canvas.height); c.restore(); };
    const medir = () => {
      const r = caja.getBoundingClientRect();
      if (!r.width || Math.abs(r.width - ancho) < 0.5) return;
      const viejo = document.createElement('canvas');
      viejo.width = lienzo.width; viejo.height = lienzo.height;
      if (lienzo.width) viejo.getContext('2d').drawImage(lienzo, 0, 0);
      const dpr = Math.min(2, window.devicePixelRatio || 1), k = r.width / W;
      for (const c of [lienzo, capa]) { c.width = Math.round(r.width * dpr); c.height = Math.round(r.width * H / W * dpr); }
      if (viejo.width) c1.drawImage(viejo, 0, 0, lienzo.width, lienzo.height);
      for (const c of [c1, c2]) c.setTransform(dpr * k, 0, 0, dpr * k, 0, 0);
      caja.style.setProperty('--paso', (32 * k) + 'px');
      ancho = r.width; atras = [];
    };

    const anchoDe = (h, p, v) => {                // v: lo deprisa que va, en unidades por ms
      if (h === HERR.pluma) return h.ancho * Math.max(.45, Math.min(1.5, 1.35 - v * .55)) * (p.pen ? .5 + p.pres : 1);
      if (h === HERR.pincel) return h.ancho * (p.pen ? .35 + p.pres * 1.3 : Math.max(.55, Math.min(1.25, 1.2 - v * .35)));
      if (h === HERR.lapiz) return h.ancho * (p.pen ? .6 + p.pres * .8 : 1);
      return h.ancho;
    };
    const PUNTA = { x: Math.cos(-Math.PI / 4), y: Math.sin(-Math.PI / 4) };   // la punta plana de la caligrafía, a 45°
    const segmento = (ctx, h, a, b, w) => {
      ctx.strokeStyle = ctx.fillStyle = h.color;
      if (h === HERR.caligrafia) {
        const nx = PUNTA.x * h.ancho / 2, ny = PUNTA.y * h.ancho / 2;
        ctx.beginPath(); ctx.moveTo(a.x + nx, a.y + ny); ctx.lineTo(b.x + nx, b.y + ny); ctx.lineTo(b.x - nx, b.y - ny); ctx.lineTo(a.x - nx, a.y - ny);
        ctx.closePath(); ctx.fill();
        ctx.lineWidth = .9; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        return;
      }
      ctx.lineWidth = w; ctx.lineCap = ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x + (a.x === b.x && a.y === b.y ? .01 : 0), b.y); ctx.stroke();
    };
    const tramo = (t, ini, ctrl, fin, wa, wb) => {    // una curva suave de un punto medio al siguiente
      const ctx = t.h === HERR.goma ? c1 : c2;
      ctx.save();
      if (t.h === HERR.goma) ctx.globalCompositeOperation = 'destination-out';
      const largo = Math.hypot(ctrl.x - ini.x, ctrl.y - ini.y) + Math.hypot(fin.x - ctrl.x, fin.y - ctrl.y);
      const n = Math.max(1, Math.ceil(largo / 1.2));
      let a = ini;
      for (let i = 1; i <= n; i++) {
        const s = i / n, r = 1 - s;
        const b = { x: r * r * ini.x + 2 * r * s * ctrl.x + s * s * fin.x, y: r * r * ini.y + 2 * r * s * ctrl.y + s * s * fin.y };
        segmento(ctx, t.h, a, b, wa + (wb - wa) * s);
        a = b;
      }
      ctx.restore();
    };
    const medio = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

    const empezar = (id, p) => {
      const h = HERR[id];
      if (h !== HERR.goma) { capa.style.opacity = h.op; capa.style.mixBlendMode = h.mezcla || 'normal'; limpiar(c2); }
      trazo = { h, pts: [p], w: anchoDe(h, p, 0) };
      tramo(trazo, p, p, p, trazo.w, trazo.w);
    };
    const seguir = p => {
      const t = trazo, pts = t.pts, ult = pts[pts.length - 1];
      const d = Math.hypot(p.x - ult.x, p.y - ult.y);
      if (d < .4) return;
      const w = t.w * .6 + anchoDe(t.h, p, d / Math.max(1, p.t - ult.t)) * .4;
      pts.push(p);
      const n = pts.length;
      tramo(t, n > 2 ? medio(pts[n - 3], pts[n - 2]) : pts[0], pts[n - 2], medio(pts[n - 2], pts[n - 1]), t.w, w);
      t.w = w;
    };
    const acabar = () => {
      const t = trazo;
      if (!t) return;
      trazo = null;
      const n = t.pts.length;
      if (n > 1) tramo(t, medio(t.pts[n - 2], t.pts[n - 1]), t.pts[n - 1], t.pts[n - 1], t.w, t.w);
      if (t.h === HERR.goma) return;
      c1.save(); c1.setTransform(1, 0, 0, 1, 0, 0);
      c1.globalAlpha = t.h.op; c1.globalCompositeOperation = t.h.mezcla || 'source-over';
      c1.drawImage(capa, 0, 0); c1.restore();
      limpiar(c2);
    };
    const guardar = () => { atras.push(c1.getImageData(0, 0, lienzo.width, lienzo.height)); if (atras.length > 12) atras.shift(); };

    /* la nota de ejemplo: «F = m · a» y un plano inclinado, que se escribe sola al verla */
    const arco = Array.from({ length: 13 }, (_, i) => { const a = (-40 - i * 30) * Math.PI / 180; return [165 + 8 * Math.cos(a), 56 + 8 * Math.sin(a)]; });
    const EJEMPLO = [
      ['caligrafia', [[44, 36], [44, 64]]], ['caligrafia', [[44, 36], [64, 36]]], ['caligrafia', [[44, 50], [59, 50]]],
      ['caligrafia', [[78, 46], [96, 46]]], ['caligrafia', [[78, 56], [96, 56]]],
      ['caligrafia', [[110, 64], [110, 48], [113, 45], [117, 46], [120, 51], [121, 64]]],
      ['caligrafia', [[121, 52], [124, 46], [128, 45], [132, 49], [133, 64]]],
      ['caligrafia', [[147, 54], [148, 54.6]]],
      ['caligrafia', arco], ['caligrafia', [[173, 46], [173, 64]]],
      ['subrayador', [[38, 58], [110, 57], [182, 58]]],
      ['lapiz', [[222, 226], [362, 226], [362, 152], [222, 226]]],
      ['lapiz', [[278.7, 196], [305.3, 182], [291.3, 155.5], [264.7, 169.5], [278.7, 196]]],
      ['rotulador', [[285, 176], [285, 218]]], ['rotulador', [[279, 210], [285, 218], [291, 210]]],
      ['pluma', [[301.6, 174.9], [337, 156]]], ['pluma', [[327.6, 155.3], [337, 156], [332.2, 164.1]]],
      ['pluma', [[351, 140], [347, 136.5], [342.5, 138], [341.5, 143], [345, 146], [349.5, 144], [351, 140], [351, 147]]],
      ['pincel', [[200, 50], [207, 58], [224, 34]]]
    ].map(([id, ps]) => {                          // cada trazo, en puntos cada 2 unidades
      const pts = [];
      for (let i = 1; i < ps.length; i++) {
        const [ax, ay] = ps[i - 1], [bx, by] = ps[i], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 2));
        for (let j = i === 1 ? 0 : 1; j <= n; j++) pts.push({ x: ax + (bx - ax) * j / n, y: ay + (by - ay) * j / n });
      }
      return { id, pts };
    });
    const escribirEjemplo = () => {
      let i = 0, j = 0, reloj = 0;
      const paso = cuantos => {                    // sigue escribiendo [cuantos] puntos; false cuando acaba
        while (cuantos-- > 0) {
          const s = EJEMPLO[i];
          if (!s) return false;
          const p = { ...s.pts[j], t: (reloj += 7), pen: false, pres: .5 };
          if (j === 0) empezar(s.id, p); else seguir(p);
          if (++j >= s.pts.length) { acabar(); i++; j = 0; }
        }
        return true;
      };
      if (reducido) { paso(Infinity); return; }
      muestra = { terminar: () => { paso(Infinity); muestra = null; } };
      const latido = () => { if (!muestra) return; if (paso(9)) requestAnimationFrame(latido); else muestra = null; };
      requestAnimationFrame(latido);
    };

    const elegir = id => {
      herr = id;
      botones.forEach(b => b.setAttribute('aria-pressed', b.dataset.herr === id ? 'true' : 'false'));
      lee.textContent = `${HERR[id].nombre} · ${HERR[id].dice}`;
    };
    botones.forEach(b => b.addEventListener('click', () => elegir(b.dataset.herr)));
    $$('[data-fondo]', hoja).forEach(b => b.addEventListener('click', () => {
      caja.dataset.fondo = b.dataset.fondo;
      $$('[data-fondo]', hoja).forEach(o => o.setAttribute('aria-pressed', o === b ? 'true' : 'false'));
    }));
    $('[data-accion="deshacer"]', hoja).addEventListener('click', () => { if (muestra) muestra.terminar(); if (atras.length) c1.putImageData(atras.pop(), 0, 0); });
    $('[data-accion="borrar"]', hoja).addEventListener('click', () => { if (muestra) muestra.terminar(); guardar(); limpiar(c1); });

    const aPunto = e => {
      const r = lienzo.getBoundingClientRect();
      return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H, t: e.timeStamp, pen: e.pointerType === 'pen', pres: e.pressure || .5 };
    };
    caja.addEventListener('pointerdown', e => {
      if (dedo !== null || (e.pointerType === 'mouse' && e.button !== 0)) return;
      if (muestra) muestra.terminar();
      e.preventDefault();
      dedo = e.pointerId; caja.setPointerCapture(dedo);
      guardar(); empezar(herr, aPunto(e));
    });
    caja.addEventListener('pointermove', e => {
      if (e.pointerId !== dedo || !trazo) return;
      for (const ev of (e.getCoalescedEvents ? e.getCoalescedEvents() : [e])) seguir(aPunto(ev));
    });
    const soltar = e => { if (e.pointerId !== dedo) return; acabar(); dedo = null; };
    caja.addEventListener('pointerup', soltar);
    caja.addEventListener('pointercancel', soltar);

    medir();
    new ResizeObserver(medir).observe(caja);
    elegir('pluma');
    cuandoSeVea(hoja, escribirEjemplo);
  }
})();
