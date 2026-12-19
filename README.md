<div align="center">
  <img src="icon.png" alt="Logo Mão de Ouro" width="110" />

  # 🪙 Mão de Ouro
  **Truco Catarinense • Baralho Espanhol • Multiplayer P2P & Bots IA**

  <p>
    <a href="https://lucashonorato777.github.io/mao-de-ouro/"><strong>🎮 Jogar Agora no Navegador</strong></a>
  </p>

  ![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=flat-square&logo=html5&logoColor=white)
  ![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=flat-square&logo=css3&logoColor=white)
  ![JavaScript](https://img.shields.io/badge/Vanilla_JS-F7DF1E?style=flat-square&logo=javascript&logoColor=black)
  ![WebRTC](https://img.shields.io/badge/Multiplayer-WebRTC_P2P-10B981?style=flat-square)
  ![Zero Build](https://img.shields.io/badge/Build-Zero_Dependencies-d4a64a?style=flat-square)
</div>

---

## 📖 Sobre o Projeto

**Mão de Ouro** é um jogo web completo de **Truco Catarinense** jogado com o tradicional **Baralho Espanhol de 40 cartas** (Ouros, Copas, Espadas e Bastos, sem 8 e 9). 

O projeto recria o clima clássico das rodas de truco de Santa Catarina — unindo tanto a vertente de **Manilhas Móveis (Vira)** com a famosa regra de mesa do **4 de Ouro**, quanto o **Modo Gaudério / Cego (Manilhas Fixas)** com cantos de *Envido* e *Flor*. Tudo roda diretamente no navegador, sem necessidade de backend dedicado, com cartas desenhadas em SVG vetorial, áudio sintético em tempo real e animações 3D.

---

## ✨ Principais Funcionalidades

- **🃏 Baralho Espanhol Vetorial (SVG):** Todas as 40 cartas são geradas via código com as tradicionais *pintas* nas bordas (quebras de moldura que identificam cada naipe) e ilustrações próprias para *Ás, Sota (10), Cavalo (11) e Rei (12)*.
- **🪙 Regra Especial do 4 de Ouro:** No modo com Vira, quem recebe o **4 de Ouro** pode acionar a troca do coringa antes de jogar sua primeira carta — configurável entre *virar nova carta do monte* ou *trocar direto com a vira da mesa*.
- **🤝 Solo (1v1) e Dupla (2v2) com IA:** Bots com 3 níveis de dificuldade (*Fácil, Médio e Difícil*), leitura de força de mão, blefe, sinais/falas de mesa e cooperação tática entre parceiros.
- **🌐 Salas Multiplayer (Online P2P & Rede Local):**
  - Criação de salas públicas ou **protegidas por senha (🔒)**.
  - Conexão direta entre amigos via código de 5 caracteres utilizando **WebRTC (PeerJS)** ou descoberta instantânea em abas locais via `BroadcastChannel`.
  - **Mesas Híbridas:** Lugares vagos na sala são preenchidos por Bots para fechar a roda a qualquer momento, com chat em tempo real e frases rápidas.
- **🏆 Perfil, Carreira e Conquistas:** Evolução de XP, patentes (*Novato da Roda* até *Lenda Mão de Ouro*), escolha de avatar, histórico recente de quedas e 6 conquistas desbloqueáveis salvas localmente.
- **🔊 Áudio Sintético (Web Audio API):** Efeitos sonoros gerados matematicamente no navegador (batida seca de carta na madeira, embaralhamento, gritos de truco e fanfarra do 4 de Ouro), sem arquivos `.mp3` pesados.

---

## 📜 Regras Suportadas e Configuráveis

| Regra / Opção | Padrão | Alternativas no Menu da Mesa |
| :--- | :--- | :--- |
| **Sistema de Manilhas** | Catarinense com Vira | Gaudério / Cego (`1♠ > 1♣ > 7♠ > 7♦`) |
| **Desempate de Naipes (Vira)** | `Bastos > Copas > Espadas > Ouros` | `Espadas > Bastos...` ou `Ouros > Espadas...` |
| **Regra do 4 de Ouro** | Ativada (Puxa do monte) | Troca direta com a Vira ou Desativada |
| **Pontuação da Queda** | 12 tentos | 24 tentos (`12 Malos + 12 Buenos`) |
| **Mão de 11** | Ativa (vê mão do parceiro no 2v2) | Decisão de jogar valendo 3 ou correr |
| **Mão de Ferro (11 × 11)** | Ativa (cartas no escuro) | Cartas abertas sem truco |
| **Envido & Flor** | Opcional | Habilitado no Modo Gaudério |
| **Marcador de Tentos** | Palitos de Fósforo | Feijões |

**Ordem base das cartas comuns:**
`3 > 2 > 1 (Ás) > 12 (Rei) > 11 (Cavalo) > 10 (Sota) > 7 > 6 > 5 > 4`

---

## ⌨️ Atalhos Rápidos (Desktop)

- **`1`**, **`2`**, **`3`** — Joga a 1ª, 2ª ou 3ª carta da sua mão.
- **`T`** — Pede **Truco** (ou aumenta a aposta quando disponível).
- **`Esc`** — Fecha gavetas laterais (Histórico da Mão / Chat da Mesa).

---

## 🗂️ Arquitetura do Projeto

O código foi estruturado de forma modular e desacoplada, sem *bundlers* ou dependências pesadas de build:

```text
mao-de-ouro/
├── index.html          # Estrutura do Menu Inicial, Mesa de Jogo e Modais
├── icon.png            # Ícone oficial do jogo
├── css/
│   └── styles.css      # Design da mesa (feltro, madeira, latão), animações 3D e responsividade
└── js/
    ├── constants.js    # Naipes, hierarquia de força, presets de regras, avatares e patentes
    ├── profile.js      # Persistência de perfil, XP, estatísticas e conquistas (localStorage)
    ├── deck.js         # Baralho espanhol de 40 cartas, cálculo de manilhas, Envido e Flor
    ├── audio.js        # Sintetizador de efeitos sonoros via Web Audio API
    ├── cards-svg.js    # Renderizador vetorial das cartas espanholas e versos
    ├── bot-ai.js       # Motor de decisão da IA (avaliação de mão, blefe e jogo em dupla)
    ├── engine.js       # Máquina de estados determinística das regras do Truco
    ├── multiplayer.js  # Gerenciador de salas com senha (PeerJS WebRTC + BroadcastChannel)
    ├── ui.js           # Camada de renderização DOM, Web Animations API e partículas
    └── app.js          # Orquestrador principal integrando Menu, Engine, IA, UI e Rede
