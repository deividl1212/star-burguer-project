(function(){
  "use strict";

  var CFG = window.STAR_BURGUER_CONFIG || {};
  var SUPABASE_URL = CFG.SUPABASE_URL || "SUA_URL_DO_SUPABASE";
  var SUPABASE_ANON_KEY = CFG.SUPABASE_ANON_KEY || "SUA_CHAVE_ANON_DO_SUPABASE";

  if (SUPABASE_URL.indexOf("SUA_URL") !== -1){
    document.body.innerHTML =
      '<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;font-family:sans-serif;color:#fbf1de;background:#0c0a0a;text-align:center;">' +
      '<div><h2 style="font-family:Anton,sans-serif;">Supabase ainda não configurado</h2>' +
      '<p style="color:#cbbfa9;max-width:360px;">Preencha as credenciais reais no arquivo <code>config.js</code>, na raiz do projeto, antes de acessar o painel administrativo.</p></div></div>';
    return;
  }

  var supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  window.supabaseClient = supabase;

  // O Supabase Auth funciona com e-mail. Para o cliente poder logar só com um
  // "usuário" (sem parecer e-mail), completamos automaticamente com este domínio interno.
  var DOMINIO_LOGIN = "@painel-starburguer.local";
  function usuarioParaEmail(usuario){
    usuario = (usuario || "").trim().toLowerCase();
    return usuario.indexOf("@") !== -1 ? usuario : usuario + DOMINIO_LOGIN;
  }

  var TIERS = [
    { value: "bronze", label: "Bronze" },
    { value: "prata", label: "Prata" },
    { value: "ouro", label: "Ouro" },
    { value: "premium", label: "Premium" }
  ];

  var kitsCache = [];
  var editingKitId = null; // null = criando novo kit

  /* ============ ELEMENTOS ============ */
  var loginScreen = document.getElementById("loginScreen");
  var dashboard = document.getElementById("dashboard");
  var loginError = document.getElementById("loginError");
  var adminMsg = document.getElementById("adminMsg");
  var kitsList = document.getElementById("kitsList");
  var formOverlay = document.getElementById("formOverlay");
  var formCard = document.getElementById("formCard");
  var kitsSection = document.getElementById("kitsSection");
  var cupomsSection = document.getElementById("cupomsSection");
  var cupomsList = document.getElementById("cupomsList");
  var cupomMsgAdmin = document.getElementById("cupomMsgAdmin");

  var cupomsCache = [];
  var editingCupomId = null;

  var promocoesSection = document.getElementById("promocoesSection");
  var promocoesList = document.getElementById("promocoesList");
  var promocaoMsgAdmin = document.getElementById("promocaoMsgAdmin");
  var promocoesCache = [];
  var editingPromocaoId = null;

  var adicionaisSection = document.getElementById("adicionaisSection");
  var adicionalMsgAdmin = document.getElementById("adicionalMsgAdmin");
  var adicionaisCache = [];
  var editingAdicionalId = null;
  function showMsg(text, isError){
    // Com o formulário aberto, o erro aparece dentro dele (a mensagem da lista fica escondida atrás)
    var erroForm = document.getElementById("fKitErro");
    if (erroForm && formOverlay.classList.contains("open")){
      erroForm.textContent = isError ? text : "";
      erroForm.style.color = "var(--red)";
    }
    adminMsg.textContent = text;
    adminMsg.style.color = isError ? "var(--red)" : "var(--cream-dim)";
    if (text){ setTimeout(function(){ adminMsg.textContent = ""; }, 3000); }
  }

  /* ============ AUTENTICAÇÃO ============ */
  function goToLogin(){
    dashboard.classList.add("hidden");
    loginScreen.classList.remove("hidden");
  }
  function goToDashboard(){
    loginScreen.classList.add("hidden");
    dashboard.classList.remove("hidden");
    loadKits();
  }

  document.getElementById("btnLogin").addEventListener("click", function(){
    var usuario = document.getElementById("loginUsuario").value.trim();
    var senha = document.getElementById("loginSenha").value;
    loginError.textContent = "";
    if (!usuario || !senha){
      loginError.textContent = "Preencha usuário e senha.";
      return;
    }
    var email = usuarioParaEmail(usuario);
    supabase.auth.signInWithPassword({ email: email, password: senha }).then(function(res){
      if (res.error){
        loginError.textContent = "Usuário ou senha inválidos.";
        return;
      }
      goToDashboard();
    });
  });

  document.getElementById("btnLogout").addEventListener("click", function(){
    supabase.auth.signOut().then(function(){ goToLogin(); });
  });

  // Mantém a sessão entre recarregamentos de página
  supabase.auth.getSession().then(function(res){
    if (res.data && res.data.session){ goToDashboard(); }
    else { goToLogin(); }
  });

  /* ============ LISTAGEM DE KITS ============ */
  function loadKits(){
    kitsList.innerHTML = '<p style="color:var(--cream-dim); font-size:0.85rem;">Carregando...</p>';
        supabase
      .from("kits")
     .select("*, kit_opcoes ( id, label, preco, preco_promocional, itens, ordem, tamanho )")
      .order("destaque", { ascending: false })
      .order("ordem", { ascending: true })
      .then(function(res){
        if (res.error){
          kitsList.innerHTML = '<p style="color:var(--red); font-size:0.85rem;">Erro ao carregar: ' + res.error.message + '</p>';
          return;
        }
        kitsCache = res.data || [];
        renderKitsList();
      });
  }

  function renderKitsList(){
    if (kitsCache.length === 0){
      kitsList.innerHTML = '<p style="color:var(--cream-dim); font-size:0.85rem;">Nenhum kit cadastrado ainda. Clique em "+ Novo kit" para começar.</p>';
      return;
    }
    kitsList.innerHTML = kitsCache.map(function(kit){
      var opcoes = (kit.kit_opcoes || []).slice().sort(function(a,b){ return a.ordem - b.ordem; });
      var precos = opcoes.map(function(o){ return Number(o.preco); });
      var faixaPreco = precos.length > 1
        ? "R$ " + Math.min.apply(null, precos).toFixed(2).replace(".", ",") + " – R$ " + Math.max.apply(null, precos).toFixed(2).replace(".", ",")
        : (precos.length === 1 ? "R$ " + precos[0].toFixed(2).replace(".", ",") : "sem preço definido");

      return (
        '<div class="kit-row ' + (kit.ativo ? "" : "inativo") + '" data-id="' + kit.id + '">' +
          '<div class="kit-row-info">' +
           '<h3>' + kit.nome + '</h3>' +
            '<span>' + faixaPreco + ' · ' + opcoes.length + ' opção(ões) · ' + (kit.ativo ? "Ativo" : "Inativo") + '</span>' +
          '</div>' +
          '<div class="kit-row-actions">' +
            '<button class="icon-btn" title="Editar" data-edit="' + kit.id + '">✎</button>' +
            '<button class="icon-btn" title="' + (kit.ativo ? "Desativar" : "Ativar") + '" data-toggle="' + kit.id + '">' + (kit.ativo ? "👁" : "🚫") + '</button>' +
            '<button class="icon-btn danger" title="Excluir" data-delete="' + kit.id + '">🗑</button>' +
          '</div>' +
        '</div>'
      );
    }).join("");

    kitsList.querySelectorAll("[data-edit]").forEach(function(btn){
      btn.addEventListener("click", function(){ openForm(btn.getAttribute("data-edit")); });
    });
    kitsList.querySelectorAll("[data-toggle]").forEach(function(btn){
      btn.addEventListener("click", function(){ toggleAtivo(btn.getAttribute("data-toggle")); });
    });
    kitsList.querySelectorAll("[data-delete]").forEach(function(btn){
      btn.addEventListener("click", function(){ deleteKit(btn.getAttribute("data-delete")); });
    });
  }

  function toggleAtivo(kitId){
    var kit = kitsCache.find(function(k){ return k.id === kitId; });
    if (!kit) return;
    supabase.from("kits").update({ ativo: !kit.ativo }).eq("id", kitId).then(function(res){
      if (res.error){ showMsg("Erro ao atualizar: " + res.error.message, true); return; }
      showMsg("Kit atualizado.");
      loadKits();
    });
  }

  function deleteKit(kitId){
    var kit = kitsCache.find(function(k){ return k.id === kitId; });
    if (!kit) return;
    if (!confirm('Excluir o kit "' + kit.nome + '"? Essa ação não pode ser desfeita.')) return;
    supabase.from("kits").delete().eq("id", kitId).then(function(res){
      if (res.error){ showMsg("Erro ao excluir: " + res.error.message, true); return; }
      if (kit.imagem_path) supabase.storage.from("kits").remove([kit.imagem_path]);
      showMsg("Kit excluído.");
      loadKits();
    });
  }

  /* ============ FORMULÁRIO (criar/editar) ============ */
  document.getElementById("btnNovoKit").addEventListener("click", function(){ openForm(null); });
  formOverlay.addEventListener("click", function(e){ if (e.target === this) closeForm(); });

  document.getElementById("tabKits").addEventListener("click", function(){
    document.getElementById("tabKits").classList.add("active");
    document.getElementById("tabCupons").classList.remove("active");
    kitsSection.classList.remove("hidden");
    cupomsSection.classList.add("hidden");
  });
 document.getElementById("tabCupons").addEventListener("click", function(){
    setActiveTab("tabCupons");
    cupomsSection.classList.remove("hidden");
    kitsSection.classList.add("hidden");
    promocoesSection.classList.add("hidden");
    loadCupons();
  });
 document.getElementById("tabPromocoes").addEventListener("click", function(){
    setActiveTab("tabPromocoes");
    promocoesSection.classList.remove("hidden");
    kitsSection.classList.add("hidden");
    cupomsSection.classList.add("hidden");
    adicionaisSection.classList.add("hidden");
    loadPromocoes();
  });
  document.getElementById("tabAdicionais").addEventListener("click", function(){
    setActiveTab("tabAdicionais");
    adicionaisSection.classList.remove("hidden");
    kitsSection.classList.add("hidden");
    cupomsSection.classList.add("hidden");
    promocoesSection.classList.add("hidden");
    loadAdicionais();
  });
  function setActiveTab(id){
    ["tabKits","tabCupons","tabPromocoes","tabAdicionais"].forEach(function(t){
      document.getElementById(t).classList.toggle("active", t === id);
    });
  }
  document.getElementById("tabKits").addEventListener("click", function(){
    setActiveTab("tabKits");
    kitsSection.classList.remove("hidden");
    cupomsSection.classList.add("hidden");
    promocoesSection.classList.add("hidden");
    adicionaisSection.classList.add("hidden");
  });
  document.getElementById("btnNovoCupom").addEventListener("click", function(){ openCupomForm(null); });
  document.getElementById("btnNovaPromocao").addEventListener("click", function(){ openPromocaoForm(null); });
  document.getElementById("btnNovoAdicional").addEventListener("click", function(){ openAdicionalForm(null); });

  function closeForm(){
    formOverlay.classList.remove("open");
  }

  function opcaoCardHTML(opcao, idx){
    opcao = opcao || { label: "", preco: "", itens: [], preco_promocional: "", tamanho: "" };
    var itensTexto = (opcao.itens || []).join("\n");
    var tamanhoAtual = opcao.tamanho || "";
    return (
      '<div class="opcao-card" data-idx="' + idx + '">' +
        (idx > 0 ? '<button type="button" class="opcao-remove" data-remove-opcao="' + idx + '">remover opção</button>' : '') +
        '<div class="form-row">' +
          '<div class="field"><label>Rótulo da opção</label><input type="text" class="opcao-label" value="' + (opcao.label || "").replace(/"/g,"&quot;") + '" placeholder="Ex: 6 Carnes"></div>' +
          '<div class="field"><label>Preço (R$)</label><input type="number" step="0.01" class="opcao-preco" value="' + (opcao.preco !== "" ? opcao.preco : "") + '" placeholder="0,00"></div>' +
        '</div>' +
        '<div class="field"><label>Tamanho (para vincular adicionais)</label><select class="opcao-tamanho">' +
          '<option value="" ' + (tamanhoAtual === "" ? "selected" : "") + '>Nenhum / não se aplica</option>' +
          '<option value="2" ' + (tamanhoAtual === "2" ? "selected" : "") + '>2</option>' +
          '<option value="6" ' + (tamanhoAtual === "6" ? "selected" : "") + '>6</option>' +
          '<option value="10" ' + (tamanhoAtual === "10" ? "selected" : "") + '>10</option>' +
        '</select>' +
          '<span class="hint" style="margin-top:4px;">Define quais adicionais aparecem para esta opção (ex: "6" mostra os adicionais cadastrados para tamanho 6).</span>' +
        '</div>' +
        '<div class="field"><label>Preço promocional (opcional)</label><input type="number" step="0.01" class="opcao-preco-promo" value="' + (opcao.preco_promocional != null ? opcao.preco_promocional : "") + '" placeholder="Deixe em branco se não houver promoção">' +
          '<span class="hint" style="margin-top:4px;">Se preenchido, o site mostra o preço normal riscado e este em destaque.</span>' +
        '</div>' +
        '<div class="field"><label>Itens inclusos (um por linha)</label><textarea class="opcao-itens" rows="4" placeholder="6 Carnes Bovina de 160g&#10;6 Pães Brioche&#10;Molhos">' + itensTexto + '</textarea></div>' +
      '</div>'
    );
  }

  /* ---- Foto do hambúrguer montado (PNG com fundo transparente) ---- */
  var FOTO_BUCKET = "kits";
  var fotoKit = null;        // { blob, ext, previewUrl } — nova foto escolhida
  var removerFotoKit = false;

  function processarFotoKit(file){
    return new Promise(function(resolve, reject){
      if (file.size > 15 * 1024 * 1024){ reject(new Error("A imagem é muito grande (máximo 15 MB).")); return; }
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function(){
        var lado = 600; // suficiente para o card, mesmo em telas de alta densidade
        var escala = Math.min(1, lado / Math.max(img.naturalWidth, img.naturalHeight));
        var canvas = document.createElement("canvas");
        canvas.width = Math.round(img.naturalWidth * escala);
        canvas.height = Math.round(img.naturalHeight * escala);
        canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height); // mantém a transparência
        URL.revokeObjectURL(url);
        canvas.toBlob(function(blob){
          if (!blob){ reject(new Error("Não foi possível processar a imagem.")); return; }
          var ext = blob.type === "image/webp" ? "webp" : "png";
          resolve({ blob: blob, ext: ext, previewUrl: URL.createObjectURL(blob), tamanhoKb: Math.round(blob.size / 1024) });
        }, "image/webp", 0.9);
      };
      img.onerror = function(){ URL.revokeObjectURL(url); reject(new Error("Esse arquivo não é uma imagem válida.")); };
      img.src = url;
    });
  }

  function previewFotoKitHTML(src){
    return src
      ? '<div style="display:flex; align-items:center; gap:12px;">' +
          '<div style="width:110px; height:96px; border-radius:12px; background:radial-gradient(circle, rgba(245,179,25,0.35), #1a1414 72%); display:flex; align-items:center; justify-content:center;">' +
            '<img src="' + src + '" alt="" style="max-width:100%; max-height:100%; object-fit:contain;">' +
          '</div>' +
          '<button type="button" class="btn-cancel" id="btnRemoverFotoKit" style="padding:6px 12px;">Remover foto</button>' +
        '</div>'
      : '<span class="hint">Sem foto: o site mostra o ícone padrão de hambúrguer.</span>';
  }

  function ligarRemoverFotoKit(){
    var btn = document.getElementById("btnRemoverFotoKit");
    if (!btn) return;
    btn.addEventListener("click", function(){
      if (fotoKit && fotoKit.previewUrl) URL.revokeObjectURL(fotoKit.previewUrl);
      fotoKit = null;
      removerFotoKit = true;
      document.getElementById("fFotoKit").value = "";
      document.getElementById("fFotoKitPreview").innerHTML = previewFotoKitHTML(null);
    });
  }

  function openForm(kitId){
    editingKitId = kitId;
    fotoKit = null;
    removerFotoKit = false;
    var kit = kitId ? kitsCache.find(function(k){ return k.id === kitId; }) : null;
    var opcoesIniciais = kit ? (kit.kit_opcoes || []).slice().sort(function(a,b){ return a.ordem - b.ordem; }) : [null];

    formCard.innerHTML =
      '<h2>' + (kit ? "Editar kit" : "Novo kit") + '</h2>' +
      '<div class="field"><label>Nome do kit</label><input type="text" id="fNome" value="' + (kit ? kit.nome.replace(/"/g,"&quot;") : "") + '" placeholder="Ex: Kit Clássico"></div>' +
      '<div class="field"><label>Descrição</label><textarea id="fDescricao" rows="3" placeholder="Descrição que aparece no cardápio">' + (kit ? kit.descricao : "") + '</textarea></div>' +
      '<div class="field"><label>Foto do hambúrguer montado (aparece no card do kit)</label>' +
        '<input type="file" id="fFotoKit" accept="image/png,image/webp">' +
        '<div id="fFotoKitPreview" style="margin-top:8px;">' + previewFotoKitHTML(kit ? kit.imagem_url : null) + '</div>' +
        '<span class="hint" style="margin-top:4px; display:block;">Use PNG com fundo transparente, de preferência quadrado. A imagem é reduzida automaticamente.</span>' +
      '</div>' +
      '<div class="form-row">' +
        '<div class="field"><label>Nível (cor no site)</label><select id="fTier">' +
          TIERS.map(function(t){ return '<option value="' + t.value + '" ' + (kit && kit.tier === t.value ? "selected" : "") + '>' + t.label + '</option>'; }).join("") +
        '</select></div>' +
      '</div>' +
     '<div class="toggle-ativo"><input type="checkbox" id="fAtivo" ' + (!kit || kit.ativo ? "checked" : "") + '><label for="fAtivo" style="margin:0;">Kit ativo (visível no site)</label></div>' +
      '<div class="toggle-ativo"><input type="checkbox" id="fDestaque" ' + (kit && kit.destaque ? "checked" : "") + '><label for="fDestaque" style="margin:0;">⭐ Destaque (Oferta da Semana)</label></div>' +
      '<div class="toggle-ativo"><input type="checkbox" id="fPulsar" ' + (kit && kit.pulsar ? "checked" : "") + '><label for="fPulsar" style="margin:0;">💫 Card pulsando (chamar atenção no site)</label></div>' +

      '<div class="opcoes-title">Opções de preço</div>' +
      '<p class="hint">Cada opção é uma variação de tamanho/preço do mesmo kit (ex: 6 carnes vs 10 carnes). Todo kit precisa de pelo menos uma opção.</p>' +
      '<div id="opcoesContainer">' + opcoesIniciais.map(function(o, i){ return opcaoCardHTML(o, i); }).join("") + '</div>' +
      '<button type="button" class="btn-add-opcao" id="btnAddOpcao">+ adicionar outra opção de preço</button>' +
      '<p class="admin-msg" id="fKitErro" role="alert"></p>' +

      '<div class="form-actions">' +
        '<button type="button" class="btn-cancel" id="btnCancelForm">Cancelar</button>' +
        '<button type="button" class="btn-primary" id="btnSaveForm">Salvar</button>' +
      '</div>';

    ligarRemoverFotoKit();
    document.getElementById("fFotoKit").addEventListener("change", function(){
      var arquivo = this.files && this.files[0];
      var prev = document.getElementById("fFotoKitPreview");
      if (!arquivo) return;
      prev.innerHTML = '<span class="hint">Processando a imagem...</span>';
      processarFotoKit(arquivo).then(function(r){
        if (fotoKit && fotoKit.previewUrl) URL.revokeObjectURL(fotoKit.previewUrl);
        fotoKit = r;
        removerFotoKit = false;
        prev.innerHTML = previewFotoKitHTML(r.previewUrl) + '<span class="hint" style="display:block; margin-top:4px;">Prévia · ' + r.tamanhoKb + ' KB</span>';
        ligarRemoverFotoKit();
      }).catch(function(e){
        fotoKit = null;
        prev.innerHTML = "";
        showMsg(e.message, true);
      });
    });

    document.getElementById("btnCancelForm").addEventListener("click", closeForm);
    document.getElementById("btnAddOpcao").addEventListener("click", function(){
      var container = document.getElementById("opcoesContainer");
      var novoIdx = container.children.length;
      var div = document.createElement("div");
      div.innerHTML = opcaoCardHTML(null, novoIdx);
      container.appendChild(div.firstElementChild);
      bindRemoveOpcaoButtons();
    });
    bindRemoveOpcaoButtons();

    document.getElementById("btnSaveForm").addEventListener("click", saveForm);
    formOverlay.classList.add("open");
  }

  function bindRemoveOpcaoButtons(){
    document.querySelectorAll("[data-remove-opcao]").forEach(function(btn){
      btn.onclick = function(){
        btn.closest(".opcao-card").remove();
      };
    });
  }

  function saveForm(){
    var nome = document.getElementById("fNome").value.trim();
    var descricao = document.getElementById("fDescricao").value.trim();
    var tier = document.getElementById("fTier").value;
    var ativo = document.getElementById("fAtivo").checked;
    var destaque = document.getElementById("fDestaque").checked;
    var pulsar = document.getElementById("fPulsar").checked;

    if (!nome){ showMsg("Informe o nome do kit.", true); return; }

    var opcaoCards = document.querySelectorAll("#opcoesContainer .opcao-card");
    var opcoes = [];
    var opcoesValidas = true;
        opcaoCards.forEach(function(card, i){
      var label = card.querySelector(".opcao-label").value.trim();
      var precoStr = card.querySelector(".opcao-preco").value;
      var precoPromoStr = card.querySelector(".opcao-preco-promo").value;
      var itensTexto = card.querySelector(".opcao-itens").value;
      var tamanho = card.querySelector(".opcao-tamanho").value || null;
      var preco = parseFloat(precoStr);
      var precoPromo = precoPromoStr.trim() === "" ? null : parseFloat(precoPromoStr);
      if (!label || isNaN(preco)){ opcoesValidas = false; }
      if (precoPromo !== null && (isNaN(precoPromo) || precoPromo <= 0 || precoPromo >= preco)){
        opcoesValidas = false;
      }
      var itens = itensTexto.split("\n").map(function(s){ return s.trim(); }).filter(function(s){ return s.length > 0; });
      opcoes.push({ label: label, preco: preco, preco_promocional: precoPromo, itens: itens, ordem: i, tamanho: tamanho });
    });

    if (!opcoesValidas || opcoes.length === 0){
      showMsg("Preencha rótulo e preço em todas as opções. O preço promocional (se usado) deve ser menor que o preço normal.", true);
      return;
    }
   var kitPayload = { nome: nome, descricao: descricao, tier: tier, ativo: ativo, destaque: destaque, pulsar: pulsar };
    var kitAntigo = editingKitId ? kitsCache.find(function(k){ return k.id === editingKitId; }) : null;
    var pathAntigo = kitAntigo ? kitAntigo.imagem_path : null;

    var btnSalvar = document.getElementById("btnSaveForm");
    btnSalvar.disabled = true;
    btnSalvar.textContent = "Salvando...";
    function falhar(texto){
      btnSalvar.disabled = false;
      btnSalvar.textContent = "Salvar";
      showMsg(texto, true);
    }

    if (fotoKit){
      var novoPath = "kit-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8) + "." + fotoKit.ext;
      supabase.storage.from(FOTO_BUCKET)
        .upload(novoPath, fotoKit.blob, { contentType: fotoKit.blob.type, cacheControl: "31536000" })
        .then(function(up){
          if (up.error){ falhar("Erro ao enviar a foto: " + up.error.message); return; }
          kitPayload.imagem_path = novoPath;
          kitPayload.imagem_url = supabase.storage.from(FOTO_BUCKET).getPublicUrl(novoPath).data.publicUrl;
          gravarKit(kitPayload, opcoes, pathAntigo, falhar);
        });
    } else {
      if (removerFotoKit){ kitPayload.imagem_url = null; kitPayload.imagem_path = null; }
      gravarKit(kitPayload, opcoes, removerFotoKit ? pathAntigo : null, falhar);
    }
  }

  // pathParaApagar: foto antiga que sai do storage depois que o kit for salvo
  function gravarKit(kitPayload, opcoes, pathParaApagar, falhar){
    function depois(kitId){
      if (pathParaApagar && pathParaApagar !== kitPayload.imagem_path){
        supabase.storage.from(FOTO_BUCKET).remove([pathParaApagar]);
      }
      salvarOpcoes(kitId, opcoes);
    }
    function erro(res){
      if (kitPayload.imagem_path) supabase.storage.from(FOTO_BUCKET).remove([kitPayload.imagem_path]);
      falhar("Erro ao salvar: " + res.error.message);
    }

    if (editingKitId){
      supabase.from("kits").update(kitPayload).eq("id", editingKitId).then(function(res){
        if (res.error){ erro(res); return; }
        depois(editingKitId);
      });
    } else {
      supabase.from("kits").insert(kitPayload).select().single().then(function(res){
        if (res.error){ erro(res); return; }
        depois(res.data.id);
      });
    }
  }

  function liberarBotaoSalvar(){
    var b = document.getElementById("btnSaveForm");
    if (b){ b.disabled = false; b.textContent = "Salvar"; }
  }

  function salvarOpcoes(kitId, opcoes){
    // Abordagem simples: apaga as opções antigas e insere as atuais do formulário
    supabase.from("kit_opcoes").delete().eq("kit_id", kitId).then(function(res){
      if (res.error){ liberarBotaoSalvar(); showMsg("Erro ao salvar opções: " + res.error.message, true); return; }
            var novasOpcoes = opcoes.map(function(o){
        return { kit_id: kitId, label: o.label, preco: o.preco, preco_promocional: o.preco_promocional, itens: o.itens, ordem: o.ordem, tamanho: o.tamanho };
      });
      supabase.from("kit_opcoes").insert(novasOpcoes).then(function(res2){
        if (res2.error){ liberarBotaoSalvar(); showMsg("Erro ao salvar opções: " + res2.error.message, true); return; }
        closeForm();
        showMsg("Kit salvo com sucesso!");
        loadKits();
      });
    });
  }

/* ============ CUPONS ============ */
    var TIPOS_DESCONTO = [
    { value: "percentual", label: "Percentual (%)" },
    { value: "fixo", label: "Valor fixo (R$)" }
  ];

  var cupomUsosCache = {};

  function loadCupons(){
    cupomsList.innerHTML = '<p style="color:var(--cream-dim); font-size:0.85rem;">Carregando...</p>';
    supabase
      .from("cupons")
      .select("id, codigo, tipo_desconto, valor, aplica_todos_kits, kits_aplicaveis, limite_uso_por_telefone, ativo, criado_em")
      .order("criado_em", { ascending: false })
      .then(function(res){
        if (res.error){
          cupomsList.innerHTML = '<p style="color:var(--red); font-size:0.85rem;">Erro ao carregar: ' + res.error.message + '</p>';
          return;
        }
        cupomsCache = res.data || [];
        carregarContagemUsos();
      });
  }

        var cupomUsosDetalhado = {}; // { cupom_id: [{ telefone, usado_em }] }
  var nomesPorTelefoneCache = {}; // { telefone: nome }

  function carregarContagemUsos(){
        supabase
      .from("cupom_usos")
      .select("id, cupom_id, telefone, usado_em")
      .order("usado_em", { ascending: false })
      .then(function(res){
        cupomUsosCache = {};
        cupomUsosDetalhado = {};
        if (!res.error && res.data){
          res.data.forEach(function(u){
            cupomUsosCache[u.cupom_id] = (cupomUsosCache[u.cupom_id] || 0) + 1;
            if (!cupomUsosDetalhado[u.cupom_id]) cupomUsosDetalhado[u.cupom_id] = [];
            cupomUsosDetalhado[u.cupom_id].push(u);
          });
        }

        var telefonesUnicos = (res.data || []).map(function(u){ return u.telefone; })
          .filter(function(t, i, arr){ return t && arr.indexOf(t) === i; });

        if (telefonesUnicos.length === 0){
          renderCupomRanking();
          renderCupomsList();
          return;
        }

        supabase.from("pedidos").select("telefone, nome_cliente").in("telefone", telefonesUnicos).then(function(resNomes){
          nomesPorTelefoneCache = {};
          if (!resNomes.error && resNomes.data){
            resNomes.data.forEach(function(p){
              if (!nomesPorTelefoneCache[p.telefone]) nomesPorTelefoneCache[p.telefone] = p.nome_cliente;
            });
          }
          renderCupomRanking();
          renderCupomsList();
        });
      });
  }

  function renderCupomRanking(){
    var el = document.getElementById("cupomRanking");
    if (!el) return;

        var ranking = cupomsCache
      .map(function(c){ return { id: c.id, codigo: c.codigo, usos: cupomUsosCache[c.id] || 0 }; })
      .filter(function(c){ return c.usos > 0; })
      .sort(function(a, b){ return b.usos - a.usos; })
      .slice(0, 3);

    if (ranking.length === 0){ el.innerHTML = ""; return; }

        var medalhas = ["🥇", "🥈", "🥉"];
    el.innerHTML =
      '<h3 style="font-size:0.95rem; color:var(--gold); margin-bottom:10px;">Cupons mais usados</h3>' +
      '<div style="display:flex; flex-wrap:wrap; gap:10px;">' +
        ranking.map(function(r, i){
          return '<div class="kit-row" style="flex:1; min-width:160px; cursor:pointer;" data-cupom-id="' + r.id + '" data-cupom-codigo="' + r.codigo + '">' +
            '<div class="kit-row-info">' +
              '<h3>' + medalhas[i] + ' ' + r.codigo + '</h3>' +
              '<span>' + r.usos + ' uso(s) · clique para ver quem usou</span>' +
            '</div>' +
          '</div>';
        }).join("") +
      '</div>';

    el.querySelectorAll("[data-cupom-id]").forEach(function(card){
      card.addEventListener("click", function(){
        abrirDetalheUsosCupom(card.getAttribute("data-cupom-id"), card.getAttribute("data-cupom-codigo"));
      });
    });
  }

  function abrirDetalheUsosCupom(cupomId, codigo){
    var usos = cupomUsosDetalhado[cupomId] || [];
            var itensHtml = usos.length
      ? usos.map(function(u){
          var d = new Date(u.usado_em);
          var dataFmt = d.toLocaleDateString("pt-BR") + " " + d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
          var nome = nomesPorTelefoneCache[u.telefone] || "Nome não identificado";
          return '<div class="kit-row"><div class="kit-row-info"><h3>' + nome + ' · ' + u.telefone + '</h3><span>' + dataFmt + '</span></div>' +
            '<div class="kit-row-actions"><button class="icon-btn danger" title="Excluir este uso" data-delete-uso="' + u.id + '">🗑</button></div></div>';
        }).join("")
      : '<p style="color:var(--cream-dim); font-size:0.85rem;">Nenhum uso registrado.</p>';

    formCard.innerHTML =
      '<h2>Quem usou "' + codigo + '"</h2>' +
      '<div style="max-height:400px; overflow-y:auto; margin:16px 0;">' + itensHtml + '</div>' +
      '<div class="form-actions">' +
        '<button type="button" class="btn-cancel" id="btnFecharDetalheCupom">Fechar</button>' +
      '</div>';

    document.getElementById("btnFecharDetalheCupom").addEventListener("click", closeForm);
    formCard.querySelectorAll("[data-delete-uso]").forEach(function(btn){
      btn.addEventListener("click", function(){
        if (!confirm("Excluir este registro de uso do cupom?")) return;
        supabase.from("cupom_usos").delete().eq("id", btn.getAttribute("data-delete-uso")).then(function(res){
          if (res.error){ showCupomMsg("Erro ao excluir: " + res.error.message, true); return; }
          closeForm();
          loadCupons();
        });
      });
    });
    formOverlay.classList.add("open");
  }
  function renderCupomsList(){
    if (cupomsCache.length === 0){
      cupomsList.innerHTML = '<p style="color:var(--cream-dim); font-size:0.85rem;">Nenhum cupom cadastrado ainda. Clique em "+ Novo cupom" para começar.</p>';
      return;
    }
    cupomsList.innerHTML = cupomsCache.map(function(c){
      var descontoTxt = c.tipo_desconto === "percentual" ? (Number(c.valor) + "%") : ("R$ " + Number(c.valor).toFixed(2).replace(".", ","));
            var abrangenciaTxt = c.aplica_todos_kits ? "Todos os kits" : ((c.kits_aplicaveis || []).length + " kit(s) específico(s)");
      var usosTxt = (cupomUsosCache[c.id] || 0) + " uso(s)";
      return (
        '<div class="kit-row ' + (c.ativo ? "" : "inativo") + '" data-id="' + c.id + '">' +
          '<div class="kit-row-info">' +
            '<h3>' + c.codigo + '</h3>' +
            '<span>-' + descontoTxt + ' · ' + abrangenciaTxt + ' · limite ' + c.limite_uso_por_telefone + 'x por telefone · ' + usosTxt + ' · ' + (c.ativo ? "Ativo" : "Inativo") + '</span>' +
          '</div>' +
          '<div class="kit-row-actions">' +
            '<button class="icon-btn" title="Editar" data-edit-cupom="' + c.id + '">✎</button>' +
            '<button class="icon-btn" title="' + (c.ativo ? "Desativar" : "Ativar") + '" data-toggle-cupom="' + c.id + '">' + (c.ativo ? "👁" : "🚫") + '</button>' +
            '<button class="icon-btn danger" title="Excluir" data-delete-cupom="' + c.id + '">🗑</button>' +
          '</div>' +
        '</div>'
      );
    }).join("");

    cupomsList.querySelectorAll("[data-edit-cupom]").forEach(function(btn){
      btn.addEventListener("click", function(){ openCupomForm(btn.getAttribute("data-edit-cupom")); });
    });
    cupomsList.querySelectorAll("[data-toggle-cupom]").forEach(function(btn){
      btn.addEventListener("click", function(){ toggleAtivoCupom(btn.getAttribute("data-toggle-cupom")); });
    });
    cupomsList.querySelectorAll("[data-delete-cupom]").forEach(function(btn){
      btn.addEventListener("click", function(){ deleteCupom(btn.getAttribute("data-delete-cupom")); });
    });
  }

  function toggleAtivoCupom(cupomId){
    var c = cupomsCache.find(function(x){ return x.id === cupomId; });
    if (!c) return;
    supabase.from("cupons").update({ ativo: !c.ativo }).eq("id", cupomId).then(function(res){
      if (res.error){ showCupomMsg("Erro ao atualizar: " + res.error.message, true); return; }
      showCupomMsg("Cupom atualizado.");
      loadCupons();
    });
  }

  function deleteCupom(cupomId){
    var c = cupomsCache.find(function(x){ return x.id === cupomId; });
    if (!c) return;
    if (!confirm('Excluir o cupom "' + c.codigo + '"? Essa ação não pode ser desfeita.')) return;
    supabase.from("cupons").delete().eq("id", cupomId).then(function(res){
      if (res.error){ showCupomMsg("Erro ao excluir: " + res.error.message, true); return; }
      showCupomMsg("Cupom excluído.");
      loadCupons();
    });
  }

  function showCupomMsg(text, isError){
    cupomMsgAdmin.textContent = text;
    cupomMsgAdmin.style.color = isError ? "var(--red)" : "var(--cream-dim)";
    if (text){ setTimeout(function(){ cupomMsgAdmin.textContent = ""; }, 3000); }
  }

  function openCupomForm(cupomId){
    editingCupomId = cupomId;
    var c = cupomId ? cupomsCache.find(function(x){ return x.id === cupomId; }) : null;
    var kitsCheckboxes = kitsCache.map(function(k){
      var checked = c && (c.kits_aplicaveis || []).indexOf(k.id) !== -1 ? "checked" : "";
      return '<label class="cupom-kit-check"><input type="checkbox" class="cupomKitCheckbox" value="' + k.id + '" ' + checked + '> ' + k.nome + '</label>';
    }).join("");

    formCard.innerHTML =
      '<h2>' + (c ? "Editar cupom" : "Novo cupom") + '</h2>' +
      '<div class="field"><label>Código do cupom</label><input type="text" id="fCodigo" value="' + (c ? c.codigo.replace(/"/g,"&quot;") : "") + '" placeholder="Ex: BEMVINDO10" style="text-transform:uppercase;"></div>' +
      '<div class="form-row">' +
        '<div class="field"><label>Tipo de desconto</label><select id="fTipoDesconto">' +
          TIPOS_DESCONTO.map(function(t){ return '<option value="' + t.value + '" ' + (c && c.tipo_desconto === t.value ? "selected" : "") + '>' + t.label + '</option>'; }).join("") +
        '</select></div>' +
        '<div class="field"><label>Valor</label><input type="number" step="0.01" id="fValor" value="' + (c ? c.valor : "") + '" placeholder="Ex: 10"></div>' +
      '</div>' +
      '<div class="field"><label>Limite de uso por telefone</label><input type="number" step="1" min="1" id="fLimiteUso" value="' + (c ? c.limite_uso_por_telefone : 1) + '"></div>' +
      '<div class="toggle-ativo"><input type="checkbox" id="fAplicaTodos" ' + (!c || c.aplica_todos_kits ? "checked" : "") + '><label for="fAplicaTodos" style="margin:0;">Aplica a todos os kits</label></div>' +
      '<div class="field" id="fieldKitsEspecificos" style="display:' + (c && !c.aplica_todos_kits ? "block" : "none") + ';">' +
        '<label>Kits específicos</label>' +
        '<div class="cupom-kits-list">' + (kitsCheckboxes || '<p class="hint" style="margin:0;">Nenhum kit cadastrado ainda.</p>') + '</div>' +
      '</div>' +
      '<div class="toggle-ativo"><input type="checkbox" id="fCupomAtivo" ' + (!c || c.ativo ? "checked" : "") + '><label for="fCupomAtivo" style="margin:0;">Cupom ativo</label></div>' +

      '<div class="form-actions">' +
        '<button type="button" class="btn-cancel" id="btnCancelForm">Cancelar</button>' +
        '<button type="button" class="btn-primary" id="btnSaveCupomForm">Salvar</button>' +
      '</div>';

    document.getElementById("btnCancelForm").addEventListener("click", closeForm);
    document.getElementById("fAplicaTodos").addEventListener("change", function(){
      document.getElementById("fieldKitsEspecificos").style.display = this.checked ? "none" : "block";
    });
    document.getElementById("btnSaveCupomForm").addEventListener("click", saveCupomForm);
    formOverlay.classList.add("open");
  }

  function saveCupomForm(){
    var codigo = document.getElementById("fCodigo").value.trim().toUpperCase();
    var tipoDesconto = document.getElementById("fTipoDesconto").value;
    var valor = parseFloat(document.getElementById("fValor").value);
    var limiteUso = parseInt(document.getElementById("fLimiteUso").value, 10);
    var aplicaTodos = document.getElementById("fAplicaTodos").checked;
    var ativo = document.getElementById("fCupomAtivo").checked;

    if (!codigo){ showCupomMsg("Informe o código do cupom.", true); return; }
    if (isNaN(valor) || valor <= 0){ showCupomMsg("Informe um valor de desconto válido.", true); return; }
    if (isNaN(limiteUso) || limiteUso <= 0){ showCupomMsg("Informe um limite de uso válido.", true); return; }

    var kitsAplicaveis = [];
    if (!aplicaTodos){
      document.querySelectorAll(".cupomKitCheckbox:checked").forEach(function(chk){
        kitsAplicaveis.push(chk.value);
      });
      if (kitsAplicaveis.length === 0){ showCupomMsg("Selecione pelo menos um kit, ou marque 'Aplica a todos os kits'.", true); return; }
    }

    var payload = {
      codigo: codigo,
      tipo_desconto: tipoDesconto,
      valor: valor,
      limite_uso_por_telefone: limiteUso,
      aplica_todos_kits: aplicaTodos,
      kits_aplicaveis: kitsAplicaveis,
      ativo: ativo
    };

    var query = editingCupomId
      ? supabase.from("cupons").update(payload).eq("id", editingCupomId)
      : supabase.from("cupons").insert(payload);

    query.then(function(res){
      if (res.error){
        var msg = res.error.message.indexOf("duplicate") !== -1 || res.error.message.indexOf("unique") !== -1
          ? "Já existe um cupom com esse código."
          : "Erro ao salvar: " + res.error.message;
        showCupomMsg(msg, true);
        return;
      }
      closeForm();
      showCupomMsg("Cupom salvo com sucesso!");
      loadCupons();
    });
  }

/* ============ PROMOÇÕES (BRINDE) ============ */
  function loadPromocoes(){
    promocoesList.innerHTML = '<p style="color:var(--cream-dim); font-size:0.85rem;">Carregando...</p>';
    supabase
      .from("promocoes")
      .select("id, titulo, descricao, item_brinde, quantidade_brinde, aplica_todos_kits, kits_aplicaveis, texto_validade, ativo, criado_em")
      .order("criado_em", { ascending: false })
      .then(function(res){
        if (res.error){
          promocoesList.innerHTML = '<p style="color:var(--red); font-size:0.85rem;">Erro ao carregar: ' + res.error.message + '</p>';
          return;
        }
        promocoesCache = res.data || [];
        renderPromocoesList();
      });
  }

  function renderPromocoesList(){
    if (promocoesCache.length === 0){
      promocoesList.innerHTML = '<p style="color:var(--cream-dim); font-size:0.85rem;">Nenhuma promoção cadastrada ainda. Clique em "+ Nova promoção" para começar.</p>';
      return;
    }
    promocoesList.innerHTML = promocoesCache.map(function(p){
      var abrangenciaTxt = p.aplica_todos_kits ? "Todos os kits" : ((p.kits_aplicaveis || []).length + " kit(s) específico(s)");
      return (
        '<div class="kit-row ' + (p.ativo ? "" : "inativo") + '" data-id="' + p.id + '">' +
          '<div class="kit-row-info">' +
            '<h3>' + p.titulo + '</h3>' +
            '<span>🎁 ' + p.quantidade_brinde + 'x ' + p.item_brinde + ' · ' + abrangenciaTxt + ' · ' + (p.ativo ? "Ativa" : "Inativa") + '</span>' +
          '</div>' +
          '<div class="kit-row-actions">' +
            '<button class="icon-btn" title="Editar" data-edit-promo="' + p.id + '">✎</button>' +
            '<button class="icon-btn" title="' + (p.ativo ? "Desativar" : "Ativar") + '" data-toggle-promo="' + p.id + '">' + (p.ativo ? "👁" : "🚫") + '</button>' +
            '<button class="icon-btn danger" title="Excluir" data-delete-promo="' + p.id + '">🗑</button>' +
          '</div>' +
        '</div>'
      );
    }).join("");

    promocoesList.querySelectorAll("[data-edit-promo]").forEach(function(btn){
      btn.addEventListener("click", function(){ openPromocaoForm(btn.getAttribute("data-edit-promo")); });
    });
    promocoesList.querySelectorAll("[data-toggle-promo]").forEach(function(btn){
      btn.addEventListener("click", function(){ toggleAtivoPromocao(btn.getAttribute("data-toggle-promo")); });
    });
    promocoesList.querySelectorAll("[data-delete-promo]").forEach(function(btn){
      btn.addEventListener("click", function(){ deletePromocao(btn.getAttribute("data-delete-promo")); });
    });
  }

  function toggleAtivoPromocao(promoId){
    var p = promocoesCache.find(function(x){ return x.id === promoId; });
    if (!p) return;
    supabase.from("promocoes").update({ ativo: !p.ativo }).eq("id", promoId).then(function(res){
      if (res.error){ showPromocaoMsg("Erro ao atualizar: " + res.error.message, true); return; }
      showPromocaoMsg("Promoção atualizada.");
      loadPromocoes();
    });
  }

  function deletePromocao(promoId){
    var p = promocoesCache.find(function(x){ return x.id === promoId; });
    if (!p) return;
    if (!confirm('Excluir a promoção "' + p.titulo + '"? Essa ação não pode ser desfeita.')) return;
    supabase.from("promocoes").delete().eq("id", promoId).then(function(res){
      if (res.error){ showPromocaoMsg("Erro ao excluir: " + res.error.message, true); return; }
      showPromocaoMsg("Promoção excluída.");
      loadPromocoes();
    });
  }

  function showPromocaoMsg(text, isError){
    promocaoMsgAdmin.textContent = text;
    promocaoMsgAdmin.style.color = isError ? "var(--red)" : "var(--cream-dim)";
    if (text){ setTimeout(function(){ promocaoMsgAdmin.textContent = ""; }, 3000); }
  }

  function openPromocaoForm(promoId){
    editingPromocaoId = promoId;
    var p = promoId ? promocoesCache.find(function(x){ return x.id === promoId; }) : null;
    var kitsCheckboxes = kitsCache.map(function(k){
      var checked = p && (p.kits_aplicaveis || []).indexOf(k.id) !== -1 ? "checked" : "";
      return '<label class="cupom-kit-check"><input type="checkbox" class="promoKitCheckbox" value="' + k.id + '" ' + checked + '> ' + k.nome + '</label>';
    }).join("");

    formCard.innerHTML =
      '<h2>' + (p ? "Editar promoção" : "Nova promoção") + '</h2>' +
      '<div class="field"><label>Título (aparece no banner)</label><input type="text" id="fTitulo" value="' + (p ? p.titulo.replace(/"/g,"&quot;") : "") + '" placeholder="Ex: Super Promoção"></div>' +
      '<div class="field"><label>Descrição (opcional)</label><textarea id="fDescricao" rows="2" placeholder="Ex: Na compra de qualquer kit com 6 ou 10 unidades">' + (p && p.descricao ? p.descricao : "") + '</textarea></div>' +
      '<div class="form-row">' +
        '<div class="field"><label>Item do brinde</label><input type="text" id="fItemBrinde" value="' + (p ? p.item_brinde.replace(/"/g,"&quot;") : "") + '" placeholder="Ex: Refrigerante 2L"></div>' +
        '<div class="field"><label>Quantidade</label><input type="number" step="1" min="1" id="fQuantidadeBrinde" value="' + (p ? p.quantidade_brinde : 1) + '"></div>' +
      '</div>' +
      '<div class="field"><label>Texto de validade (opcional)</label><input type="text" id="fTextoValidade" value="' + (p && p.texto_validade ? p.texto_validade.replace(/"/g,"&quot;") : "") + '" placeholder="Ex: até 26/07 ou enquanto durarem os estoques"></div>' +
      '<div class="toggle-ativo"><input type="checkbox" id="fPromoAplicaTodos" ' + (!p || p.aplica_todos_kits ? "checked" : "") + '><label for="fPromoAplicaTodos" style="margin:0;">Aplica a todos os kits</label></div>' +
      '<div class="field" id="fieldPromoKitsEspecificos" style="display:' + (p && !p.aplica_todos_kits ? "block" : "none") + ';">' +
        '<label>Kits específicos</label>' +
        '<div class="cupom-kits-list">' + (kitsCheckboxes || '<p class="hint" style="margin:0;">Nenhum kit cadastrado ainda.</p>') + '</div>' +
      '</div>' +
      '<div class="toggle-ativo"><input type="checkbox" id="fPromoAtivo" ' + (!p || p.ativo ? "checked" : "") + '><label for="fPromoAtivo" style="margin:0;">Promoção ativa (visível no site)</label></div>' +

      '<div class="form-actions">' +
        '<button type="button" class="btn-cancel" id="btnCancelForm">Cancelar</button>' +
        '<button type="button" class="btn-primary" id="btnSavePromocaoForm">Salvar</button>' +
      '</div>';

    document.getElementById("btnCancelForm").addEventListener("click", closeForm);
    document.getElementById("fPromoAplicaTodos").addEventListener("change", function(){
      document.getElementById("fieldPromoKitsEspecificos").style.display = this.checked ? "none" : "block";
    });
    document.getElementById("btnSavePromocaoForm").addEventListener("click", savePromocaoForm);
    formOverlay.classList.add("open");
  }

  function savePromocaoForm(){
    var titulo = document.getElementById("fTitulo").value.trim();
    var descricao = document.getElementById("fDescricao").value.trim();
    var itemBrinde = document.getElementById("fItemBrinde").value.trim();
    var quantidadeBrinde = parseInt(document.getElementById("fQuantidadeBrinde").value, 10);
    var textoValidade = document.getElementById("fTextoValidade").value.trim();
    var aplicaTodos = document.getElementById("fPromoAplicaTodos").checked;
    var ativo = document.getElementById("fPromoAtivo").checked;

    if (!titulo){ showPromocaoMsg("Informe o título da promoção.", true); return; }
    if (!itemBrinde){ showPromocaoMsg("Informe o item do brinde.", true); return; }
    if (isNaN(quantidadeBrinde) || quantidadeBrinde <= 0){ showPromocaoMsg("Informe uma quantidade válida.", true); return; }

    var kitsAplicaveis = [];
    if (!aplicaTodos){
      document.querySelectorAll(".promoKitCheckbox:checked").forEach(function(chk){
        kitsAplicaveis.push(chk.value);
      });
      if (kitsAplicaveis.length === 0){ showPromocaoMsg("Selecione pelo menos um kit, ou marque 'Aplica a todos os kits'.", true); return; }
    }

    var payload = {
      titulo: titulo,
      descricao: descricao,
      item_brinde: itemBrinde,
      quantidade_brinde: quantidadeBrinde,
      texto_validade: textoValidade,
      aplica_todos_kits: aplicaTodos,
      kits_aplicaveis: kitsAplicaveis,
      ativo: ativo
    };

    var query = editingPromocaoId
      ? supabase.from("promocoes").update(payload).eq("id", editingPromocaoId)
      : supabase.from("promocoes").insert(payload);

    query.then(function(res){
      if (res.error){ showPromocaoMsg("Erro ao salvar: " + res.error.message, true); return; }
      closeForm();
      showPromocaoMsg("Promoção salva com sucesso!");
      loadPromocoes();
    });
  }

    function loadAdicionais(){
    var list = document.getElementById("adicionaisList2");
    list.innerHTML = '<p style="color:var(--cream-dim); font-size:0.85rem;">Carregando...</p>';
    supabase
      .from("adicionais")
            .select("id, nome, preco, tamanho, aplica_todos_tamanhos, modo_abrangencia, kits_aplicaveis, ordem, ativo")
      .order("ordem", { ascending: true })
      .then(function(res){
        if (res.error){
          list.innerHTML = '<p style="color:var(--red); font-size:0.85rem;">Erro ao carregar: ' + res.error.message + '</p>';
          return;
        }
        adicionaisCache = res.data || [];
        renderAdicionaisList();
      });
  }

    function loadAdicionais(){
    var list2 = document.getElementById("adicionaisList2Col");
    var list6 = document.getElementById("adicionaisList6Col");
    var list10 = document.getElementById("adicionaisList10Col");
    list2.innerHTML = '<p style="color:var(--cream-dim); font-size:0.85rem;">Carregando...</p>';
    list6.innerHTML = "";
    list10.innerHTML = "";
    supabase
           .from("adicionais")
      .select("id, nome, preco, tamanho, aplica_todos_tamanhos, modo_abrangencia, kits_aplicaveis, ordem, ativo")
      .order("ordem", { ascending: true })
      .then(function(res){
        if (res.error){
          list2.innerHTML = '<p style="color:var(--red); font-size:0.85rem;">Erro ao carregar: ' + res.error.message + '</p>';
          return;
        }
        adicionaisCache = res.data || [];
        renderAdicionaisList();
      });
  }

  function renderAdicionaisList(){
    var list2 = document.getElementById("adicionaisList2Col");
    var list6 = document.getElementById("adicionaisList6Col");
    var list10 = document.getElementById("adicionaisList10Col");

        function itemHTML(a){
      var abrangenciaTxt = a.modo_abrangencia === "kits"
        ? ((a.kits_aplicaveis || []).length + " kit(s) específico(s)")
        : (a.aplica_todos_tamanhos ? "Todos os tamanhos" : ("Kits de " + (a.tamanho || "?")));
      return (
        '<div class="kit-row ' + (a.ativo ? "" : "inativo") + '" data-id="' + a.id + '">' +
          '<div class="kit-row-info">' +
            '<h3>' + a.nome + '</h3>' +
            '<span>R$ ' + Number(a.preco).toFixed(2).replace(".", ",") + ' · ' + abrangenciaTxt + ' · ' + (a.ativo ? "Ativo" : "Inativo") + '</span>' +
          '</div>' +
          '<div class="kit-row-actions">' +
            '<button class="icon-btn" title="Editar" data-edit-adic="' + a.id + '">✎</button>' +
            '<button class="icon-btn" title="' + (a.ativo ? "Desativar" : "Ativar") + '" data-toggle-adic="' + a.id + '">' + (a.ativo ? "👁" : "🚫") + '</button>' +
            '<button class="icon-btn danger" title="Excluir" data-delete-adic="' + a.id + '">🗑</button>' +
          '</div>' +
        '</div>'
      );
    }

       var itensTamanho = adicionaisCache.filter(function(a){ return a.modo_abrangencia !== "kits"; });
    var itensKitsEspecificos = adicionaisCache.filter(function(a){ return a.modo_abrangencia === "kits"; });

    var itensTodos = itensTamanho.filter(function(a){ return a.aplica_todos_tamanhos; });
    var itens2 = itensTamanho.filter(function(a){ return !a.aplica_todos_tamanhos && a.tamanho === "2"; });
    var itens6 = itensTamanho.filter(function(a){ return !a.aplica_todos_tamanhos && a.tamanho === "6"; });
    var itens10 = itensTamanho.filter(function(a){ return !a.aplica_todos_tamanhos && a.tamanho === "10"; });

    var listaFinal2 = itens2.concat(itensTodos);
    var listaFinal6 = itens6.concat(itensTodos);
    var listaFinal10 = itens10.concat(itensTodos);

    list2.innerHTML = listaFinal2.length ? listaFinal2.map(itemHTML).join("") : '<p style="color:var(--cream-dim); font-size:0.85rem;">Nenhum adicional cadastrado para kits de 2.</p>';
    list6.innerHTML = listaFinal6.length ? listaFinal6.map(itemHTML).join("") : '<p style="color:var(--cream-dim); font-size:0.85rem;">Nenhum adicional cadastrado para kits de 6.</p>';
    list10.innerHTML = listaFinal10.length ? listaFinal10.map(itemHTML).join("") : '<p style="color:var(--cream-dim); font-size:0.85rem;">Nenhum adicional cadastrado para kits de 10.</p>';

    var listKitsEspecificos = document.getElementById("adicionaisListKitsCol");
    if (listKitsEspecificos){
      listKitsEspecificos.innerHTML = itensKitsEspecificos.length ? itensKitsEspecificos.map(itemHTML).join("") : '<p style="color:var(--cream-dim); font-size:0.85rem;">Nenhum adicional cadastrado por kit específico.</p>';
    }

    document.querySelectorAll("[data-edit-adic]").forEach(function(btn){
      btn.addEventListener("click", function(){ openAdicionalForm(btn.getAttribute("data-edit-adic")); });
    });
    document.querySelectorAll("[data-toggle-adic]").forEach(function(btn){
      btn.addEventListener("click", function(){ toggleAtivoAdicional(btn.getAttribute("data-toggle-adic")); });
    });
    document.querySelectorAll("[data-delete-adic]").forEach(function(btn){
      btn.addEventListener("click", function(){ deleteAdicional(btn.getAttribute("data-delete-adic")); });
    });
  }

  function toggleAtivoAdicional(id){
    var a = adicionaisCache.find(function(x){ return x.id === id; });
    if (!a) return;
    supabase.from("adicionais").update({ ativo: !a.ativo }).eq("id", id).then(function(res){
      if (res.error){ showAdicionalMsg("Erro ao atualizar: " + res.error.message, true); return; }
      showAdicionalMsg("Adicional atualizado.");
      loadAdicionais();
    });
  }

  function deleteAdicional(id){
    var a = adicionaisCache.find(function(x){ return x.id === id; });
    if (!a) return;
    if (!confirm('Excluir o adicional "' + a.nome + '"? Essa ação não pode ser desfeita.')) return;
    supabase.from("adicionais").delete().eq("id", id).then(function(res){
      if (res.error){ showAdicionalMsg("Erro ao excluir: " + res.error.message, true); return; }
      showAdicionalMsg("Adicional excluído.");
      loadAdicionais();
    });
  }

  function showAdicionalMsg(text, isError){
    adicionalMsgAdmin.textContent = text;
    adicionalMsgAdmin.style.color = isError ? "var(--red)" : "var(--cream-dim)";
    if (text){ setTimeout(function(){ adicionalMsgAdmin.textContent = ""; }, 3000); }
  }

           function openAdicionalForm(id){
    editingAdicionalId = id;
    var a = id ? adicionaisCache.find(function(x){ return x.id === id; }) : null;
    var tamanhoAtual = a ? (a.tamanho || "") : "";
    var modoAtual = a ? (a.modo_abrangencia || "tamanho") : "tamanho";
    var kitsCheckboxes = kitsCache.map(function(k){
      var checked = a && (a.kits_aplicaveis || []).indexOf(k.id) !== -1 ? "checked" : "";
      return '<label class="cupom-kit-check"><input type="checkbox" class="adicKitCheckbox" value="' + k.id + '" ' + checked + '> ' + k.nome + '</label>';
    }).join("");

    formCard.innerHTML =
      '<h2>' + (a ? "Editar adicional" : "Novo adicional") + '</h2>' +
      '<div class="field"><label>Nome do adicional</label><input type="text" id="fAdicNome" value="' + (a ? a.nome.replace(/"/g,"&quot;") : "") + '" placeholder="Ex: Bacon, 12 fatias"></div>' +
      '<div class="field"><label>Preço (R$)</label><input type="number" step="0.01" id="fAdicPreco" value="' + (a ? a.preco : "") + '" placeholder="0,00"></div>' +

      '<div class="field"><label>Como este adicional deve ser vinculado?</label>' +
        '<div class="toggle-row">' +
          '<button type="button" class="toggle-btn ' + (modoAtual==="tamanho"?"active":"") + '" id="modoTamanhoBtn">Por tamanho (2/6/10)</button>' +
          '<button type="button" class="toggle-btn ' + (modoAtual==="kits"?"active":"") + '" id="modoKitsBtn">Por kit específico</button>' +
        '</div>' +
      '</div>' +

      '<div class="field" id="fieldModoTamanho" style="display:' + (modoAtual==="tamanho"?"block":"none") + ';">' +
        '<div class="toggle-ativo"><input type="checkbox" id="fAdicAplicaTodos" ' + (a && a.aplica_todos_tamanhos ? "checked" : "") + '><label for="fAdicAplicaTodos" style="margin:0;">Aplica a todos os tamanhos</label></div>' +
        '<div class="field" id="fieldAdicTamanho" style="display:' + (a && a.aplica_todos_tamanhos ? "none" : "block") + ';">' +
          '<label>Para qual tamanho de kit</label><select id="fAdicTamanho">' +
            '<option value="2" ' + (tamanhoAtual === "2" ? "selected" : "") + '>Kits de 2</option>' +
            '<option value="6" ' + (tamanhoAtual === "6" ? "selected" : "") + '>Kits de 6</option>' +
            '<option value="10" ' + (tamanhoAtual === "10" ? "selected" : "") + '>Kits de 10</option>' +
          '</select>' +
        '</div>' +
      '</div>' +

      '<div class="field" id="fieldModoKits" style="display:' + (modoAtual==="kits"?"block":"none") + ';">' +
        '<label>Kits específicos</label>' +
        '<div class="cupom-kits-list">' + (kitsCheckboxes || '<p class="hint" style="margin:0;">Nenhum kit cadastrado ainda.</p>') + '</div>' +
      '</div>' +

      '<div class="toggle-ativo"><input type="checkbox" id="fAdicAtivo" ' + (!a || a.ativo ? "checked" : "") + '><label for="fAdicAtivo" style="margin:0;">Adicional ativo</label></div>' +

      '<div class="form-actions">' +
        '<button type="button" class="btn-cancel" id="btnCancelForm">Cancelar</button>' +
        '<button type="button" class="btn-primary" id="btnSaveAdicionalForm">Salvar</button>' +
      '</div>';

    var modoAtualLocal = modoAtual;

    document.getElementById("btnCancelForm").addEventListener("click", closeForm);
    document.getElementById("fAdicAplicaTodos").addEventListener("change", function(){
      document.getElementById("fieldAdicTamanho").style.display = this.checked ? "none" : "block";
    });
    document.getElementById("modoTamanhoBtn").addEventListener("click", function(){
      modoAtualLocal = "tamanho";
      document.getElementById("modoTamanhoBtn").classList.add("active");
      document.getElementById("modoKitsBtn").classList.remove("active");
      document.getElementById("fieldModoTamanho").style.display = "block";
      document.getElementById("fieldModoKits").style.display = "none";
    });
    document.getElementById("modoKitsBtn").addEventListener("click", function(){
      modoAtualLocal = "kits";
      document.getElementById("modoKitsBtn").classList.add("active");
      document.getElementById("modoTamanhoBtn").classList.remove("active");
      document.getElementById("fieldModoKits").style.display = "block";
      document.getElementById("fieldModoTamanho").style.display = "none";
    });
    document.getElementById("btnSaveAdicionalForm").addEventListener("click", function(){
      saveAdicionalForm(modoAtualLocal);
    });
    formOverlay.classList.add("open");
  }
    function saveAdicionalForm(modo){
    var nome = document.getElementById("fAdicNome").value.trim();
    var preco = parseFloat(document.getElementById("fAdicPreco").value);
    var ativo = document.getElementById("fAdicAtivo").checked;

    if (!nome){ showAdicionalMsg("Informe o nome do adicional.", true); return; }
    if (isNaN(preco) || preco < 0){ showAdicionalMsg("Informe um preço válido.", true); return; }

    var payload = { nome: nome, preco: preco, ativo: ativo, modo_abrangencia: modo };

    if (modo === "tamanho"){
      var aplicaTodos = document.getElementById("fAdicAplicaTodos").checked;
      payload.aplica_todos_tamanhos = aplicaTodos;
      payload.tamanho = aplicaTodos ? null : document.getElementById("fAdicTamanho").value;
      payload.kits_aplicaveis = [];
    } else {
      var kitsAplicaveis = [];
      document.querySelectorAll(".adicKitCheckbox:checked").forEach(function(chk){
        kitsAplicaveis.push(chk.value);
      });
      if (kitsAplicaveis.length === 0){ showAdicionalMsg("Selecione pelo menos um kit.", true); return; }
      payload.kits_aplicaveis = kitsAplicaveis;
      payload.aplica_todos_tamanhos = false;
      payload.tamanho = null;
    }

    var query = editingAdicionalId
      ? supabase.from("adicionais").update(payload).eq("id", editingAdicionalId)
      : supabase.from("adicionais").insert(payload);

    query.then(function(res){
      if (res.error){ showAdicionalMsg("Erro ao salvar: " + res.error.message, true); return; }
      closeForm();
      showAdicionalMsg("Adicional salvo com sucesso!");
      loadAdicionais();
    });
  }

})();