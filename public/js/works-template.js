// =============================================================
// 作品詳細ページ テンプレート定義＆表操作共通スクリプト
// （admin.js / portal-works.js 共通）
// =============================================================

const WORK_PAGE_TEMPLATES = {
  standard: {
    label: '1. 標準紹介ページ（バランス型）',
    icon: 'fa-solid fa-file-lines',
    html: `
      <h2>作品について</h2>
      <p>この作品の概要や制作したきっかけをここに記入します。</p>
      <h2>主な機能・見どころ</h2>
      <ul>
        <li>機能・特徴 1：具体的なポイントを記載</li>
        <li>機能・特徴 2：こだわったUIや演出など</li>
        <li>機能・特徴 3：工夫したアルゴリズムや仕組み</li>
      </ul>
      <h2>使い方・遊び方</h2>
      <ol>
        <li>「作品を開く」ボタンからページにアクセスします。</li>
        <li>画面の案内に従って操作してください。</li>
      </ol>
      <h2>今後のアップデート予定</h2>
      <p>追加予定の機能や改善したい点があれば記入してください。</p>
    `,
  },
  game: {
    label: '2. ゲーム・インタラクティブ作品用',
    icon: 'fa-solid fa-gamepad',
    html: `
      <h2>ストーリー・ゲーム概要</h2>
      <p>ゲームの世界観やクリア条件、ジャンルなどを紹介します。</p>
      <h2>操作方法</h2>
      <table>
        <thead>
          <tr><th>キー / 操作</th><th>アクション</th></tr>
        </thead>
        <tbody>
          <tr><td>WASD / 矢印キー</td><td>移動</td></tr>
          <tr><td>スペースキー / クリック</td><td>ジャンプ・決定・攻撃</td></tr>
          <tr><td>Esc / Pキー</td><td>ポーズメニュー</td></tr>
        </tbody>
      </table>
      <h2>動作環境・使用エンジン</h2>
      <ul>
        <li>使用ツール・言語：Unity / C# / JavaScript など</li>
        <li>推奨ブラウザ・OS：PC（Chrome / Edge 最新版）</li>
      </ul>
      <h2>制作者からの攻略アドバイス</h2>
      <blockquote>序盤はアイテムを集めながら進むのがおすすめです！</blockquote>
    `,
  },
  web: {
    label: '3. Webアプリ・便利ツール紹介用',
    icon: 'fa-solid fa-globe',
    html: `
      <h2>ツール概要・解決できる課題</h2>
      <p>このWebアプリ・ツールがどんな場面で役立つかを説明します。</p>
      <h2>主要機能一覧</h2>
      <ul>
        <li><strong>機能A：</strong>説明テキスト</li>
        <li><strong>機能B：</strong>説明テキスト</li>
        <li><strong>機能C：</strong>説明テキスト</li>
      </ul>
      <h2>使用技術スタック</h2>
      <table>
        <thead>
          <tr><th>領域</th><th>使用技術</th></tr>
        </thead>
        <tbody>
          <tr><td>フロントエンド</td><td>HTML / CSS / JavaScript</td></tr>
          <tr><td>バックエンド / API</td><td>Cloudflare Workers / Python など</td></tr>
        </tbody>
      </table>
    `,
  },
  tech: {
    label: '4. 技術解説・制作レポート用',
    icon: 'fa-solid fa-microchip',
    html: `
      <h2>制作の目的・背景</h2>
      <p>なぜこのテーマに取り組んだのか、研究・開発の背景をまとめます。</p>
      <h2>システム構成・仕組み</h2>
      <p>全体の処理の流れや使用したライブラリ・ハードウェア構成を解説します。</p>
      <h2>技術的に工夫した点</h2>
      <ul>
        <li>処理速度やメモリ効率の改善ポイント</li>
        <li>エラー処理やセキュリティ対策</li>
      </ul>
      <h2>苦労した点と解決策</h2>
      <blockquote>開発中に直面したバグや課題と、それをどう乗り越えたかを記録します。</blockquote>
    `,
  },
  simple: {
    label: '5. シンプル（自由記述・白紙ベース）',
    icon: 'fa-solid fa-align-left',
    html: `
      <h2>作品紹介</h2>
      <p>ここに自由なレイアウトで作品の説明を記入してください。</p>
    `,
  },
  music: {
    label: '6. 軽音楽・演奏動画用',
    icon: 'fa-solid fa-music',
    html: `
      <h2>楽曲・バンド紹介</h2>
      <p>演奏した楽曲名・オリジナル曲のテーマや、バンド・ユニットの紹介を記入します。</p>
      <h2>参考にした動画（楽器・パート別）</h2>
      <table>
        <thead>
          <tr><th>楽器・パート</th><th>参考動画（URL・タイトル）</th></tr>
        </thead>
        <tbody>
          <tr><td>ギター（Gt.）</td><td>動画URLや参考にしたポイントを記入</td></tr>
          <tr><td>ベース（Ba.）</td><td>動画URLや参考にしたポイントを記入</td></tr>
          <tr><td>ドラム（Dr.）</td><td>動画URLや参考にしたポイントを記入</td></tr>
        </tbody>
      </table>
      <h2>演奏・音作りのこだわりポイント</h2>
      <ul>
        <li>エフェクター・アンプ設定や機材の工夫</li>
        <li>原曲からアレンジした箇所や聴いてほしいポイント</li>
      </ul>
      <h2>メンバーからのコメント</h2>
      <blockquote>練習で意識した点や、聴いてくれる人へのメッセージをどうぞ！</blockquote>
    `,
  },
    report: {
    label: '7. ランキング結果・コンテスト報告用',
    icon: 'fa-solid fa-trophy',
    html: `
      <&結果</h2>
      <div><br>
      <&
      <&
      <&<th>順位</th><th>名前</th><th>スコア</th></tr>
      </thead>
      <&
      <&<td>１位</td><td>〇〇</td><td>１００点</td></tr>
      <&<td>２位</td><td><span style="color: rgb(171, 177, 191); font-size: 15.68px; font-style: normal; font-weight: 400;">〇〇</span></td><td>９０点</td></tr>
      <&<td>３位</td><td><span style="color: rgb(171, 177, 191); font-size: 15.68px; font-style: normal; font-weight: 400;">〇〇</span></td><td>８０点</td></tr>
      </tbody>
      </table>
      </div>
    `,
  },
};

// ================= リッチエディタ共通：表の挿入・行/列の増減 =================
function insertRichTable(editorId) {
  const editor = document.getElementById(editorId);
  if (!editor) return;
  editor.focus();
  document.execCommand(
    'insertHTML',
    false,
    `<table>
      <thead>
        <tr><th>項目</th><th>内容</th></tr>
      </thead>
      <tbody>
        <tr><td>項目1</td><td>詳細を記入</td></tr>
        <tr><td>項目2</td><td>詳細を記入</td></tr>
      </tbody>
    </table><p></p>`
  );
}

function getSelectedRichTableCell(editorId) {
  const editor = document.getElementById(editorId);
  const selection = window.getSelection();
  if (!editor || !selection || selection.rangeCount === 0) return null;

  let node = selection.anchorNode;
  if (node && node.nodeType === Node.TEXT_NODE) {
    node = node.parentNode;
  }
  if (!node || !editor.contains(node)) return null;

  const cell = node.closest('td, th');
  const row = cell ? cell.closest('tr') : null;
  const table = row ? row.closest('table') : null;
  if (!cell || !row || !table || !editor.contains(table)) return null;

  return { cell, row, table };
}

function addRichTableRow(editorId) {
  const target = getSelectedRichTableCell(editorId);
  if (!target) {
    showToast('増やしたい表の中のマスをクリックしてから押してください', 'info');
    return;
  }

  const colCount = target.row.cells.length;
  const newRow = document.createElement('tr');
  for (let i = 0; i < colCount; i++) {
    const td = document.createElement('td');
    td.textContent = '詳細を記入';
    newRow.appendChild(td);
  }

  if (target.row.parentElement && target.row.parentElement.tagName === 'THEAD') {
    const tbody = target.table.querySelector('tbody');
    if (tbody) {
      tbody.insertBefore(newRow, tbody.firstChild);
    } else {
      target.table.appendChild(newRow);
    }
  } else {
    target.row.after(newRow);
  }
}

function addRichTableCol(editorId) {
  const target = getSelectedRichTableCell(editorId);
  if (!target) {
    showToast('増やしたい表の中のマスをクリックしてから押してください', 'info');
    return;
  }

  const colIdx = target.cell.cellIndex;
  target.table.querySelectorAll('tr').forEach((tr) => {
    const isHeader =
      (tr.parentElement && tr.parentElement.tagName === 'THEAD') || Boolean(tr.querySelector('th'));
    const newCell = document.createElement(isHeader ? 'th' : 'td');
    newCell.textContent = isHeader ? '見出し' : '内容';

    const refCell = tr.cells[colIdx];
    if (refCell) {
      refCell.after(newCell);
    } else {
      tr.appendChild(newCell);
    }
  });
}

function removeRichTableRow(editorId) {
  const target = getSelectedRichTableCell(editorId);
  if (!target) {
    showToast('削除したい行のマスをクリックしてから押してください', 'info');
    return;
  }

  if (target.table.querySelectorAll('tr').length <= 1) {
    target.table.remove();
    return;
  }
  target.row.remove();
}

function removeRichTableCol(editorId) {
  const target = getSelectedRichTableCell(editorId);
  if (!target) {
    showToast('削除したい列のマスをクリックしてから押してください', 'info');
    return;
  }

  const colIdx = target.cell.cellIndex;
  if (target.row.cells.length <= 1) {
    target.table.remove();
    return;
  }

  target.table.querySelectorAll('tr').forEach((tr) => {
    if (tr.cells[colIdx]) {
      tr.cells[colIdx].remove();
    }
  });
}