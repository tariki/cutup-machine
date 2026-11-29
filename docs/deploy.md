# Cloud Run デプロイ手順

Google Cloud を初めて使う人向けに、Cloud Run へデプロイするまでの手順と、各手順の意味を説明します。アプリの構成・リソース要件の考え方は `architecture.md` の「コンテナ化(Docker)」「パフォーマンス要件」を参照してください。

コマンドはすべてターミナルで実行します(リポジトリのルートで実行する前提)。

## 全体の流れ

```text
準備                        Google Cloud の設定               デプロイと確認
① gcloud を入れる  ─▶  ③ プロジェクト作成   ─▶  ⑤ ビルド権限の調整  ─▶  ⑥ デプロイ
② ログイン              ④ API を有効にする                           ⑦ 動作確認
                                                                    ⑧ 費用の上限
```

本アプリはAPIキー等の機密情報を扱わない(`architecture.md`の「セキュリティアーキテクチャ」参照)ため、参考にした他プロジェクトの手順にある Secret Manager への登録や、Cloud Run 実行用の専用サービスアカウント作成は不要です。

### 最初に決めておくこと

| 項目 | おすすめ | 理由 |
| --- | --- | --- |
| プロジェクト | **Cloud Run 用に新しく作る** | 他のプロジェクトと請求・権限を混在させない |
| リージョン(サーバーを置く場所) | `asia-northeast1`(東京) | 日本語コンテンツを扱うアプリであり、国内利用者に近く応答が速い |

### 事前に必要なもの

* Google アカウント
* **クレジットカード**: Cloud Run を使うには請求先アカウントの登録が必要です。Cloud Run には毎月の無料枠があり、少ないアクセスなら無料枠に収まる見込みですが、登録自体は必須です。

## ① gcloud(Google Cloud のコマンドツール)を入れる

**意味**: Google Cloud をターミナルから操作するための公式ツールです。ブラウザの管理画面(コンソール)でできることを、コマンドで行えます。

本プロジェクトの開発コンテナ(`.devcontainer/`、Debian 12)では、公式aptリポジトリから導入する:

```bash
sudo apt-get update
sudo apt-get install -y apt-transport-https ca-certificates gnupg curl
curl -fsSL https://packages.cloud.google.com/apt/doc/apt-key.gpg | sudo gpg --dearmor -o /usr/share/keyrings/cloud.google.gpg
echo "deb [signed-by=/usr/share/keyrings/cloud.google.gpg] https://packages.cloud.google.com/apt cloud-sdk main" | sudo tee /etc/apt/sources.list.d/google-cloud-sdk.list
sudo apt-get update
sudo apt-get install -y google-cloud-cli
gcloud --version
```

Mac(Homebrew)の場合:

```bash
brew install --cask google-cloud-sdk
gcloud --version
```

どちらの方法でもない場合は、公式のインストール手順からインストーラーを使ってください。

## ② ログインする

**意味**: gcloud に、あなたの Google アカウントで操作する権限を与えます。

```bash
gcloud auth login
```

ブラウザが開くので、Google アカウントでログインして許可してください。

## ③ プロジェクトを作り、請求先アカウントをつなぐ

**意味**: プロジェクトは、Google Cloud で使うものをまとめる「箱」です。費用も権限もプロジェクト単位で管理されます。請求先アカウントは、費用を支払うための登録情報です。

### 3-1. 請求先アカウントを用意する

まだ持っていない場合は、ブラウザで Google Cloud コンソールのお支払いを開き、クレジットカードを登録して作成します。初めての場合は、新規ユーザー向けの無料クレジットが付くことがあります。

### 3-2. プロジェクトを作る

プロジェクト ID は世界中で重複しない名前にする必要があります(例: `cutup-machine-` の後に好きな英数字)。以降のコマンドで使うため、最初に変数に入れておきます。

```bash
# 自分で決めたプロジェクト ID に置き換える
PROJECT_ID=cutup-machine-xxxx

gcloud projects create $PROJECT_ID --name="Cutup Machine"

# 以降のコマンドの既定のプロジェクトとリージョンを設定する
gcloud config set project $PROJECT_ID
gcloud config set run/region asia-northeast1
```

「既に使われている」というエラーが出たら、別の ID にしてください。失敗しても何も作られないので、作成を試しても問題ありません。

> ターミナルを閉じると `PROJECT_ID` の設定は消えます。途中で再開するときは、`PROJECT_ID=...` をもう一度実行してください。

#### 組織の中に作る場合

組織(Google Workspace や Cloud Identity のドメインに付く、プロジェクトをまとめる上位の階層)がある場合は、プロジェクトを組織の中に作ると、組織の権限やセキュリティのルールがまとめて適用される。複数のアプリを作る予定なら、組織の中に作ることをおすすめする。

```bash
# 組織の ID(数字)を調べる
gcloud organizations list

# 組織の ID を指定して作る(上記の gcloud projects create の代わりに実行する)
gcloud projects create $PROJECT_ID --name="Cutup Machine" --organization=<組織のID>
```

組織の中に作ったプロジェクトでは、組織のルール(`iam.automaticIamGrantsForDefaultServiceAccounts`)により、ビルド用のサービスアカウントに権限が自動で付かない。⑤でその権限を付与する(組織外のプロジェクトでは自動付与される`roles/editor`を⑤で剥奪する)。

### 3-3. 請求先アカウントをつなぐ

```bash
# 請求先アカウントの ID(XXXXXX-XXXXXX-XXXXXX の形)を調べる
gcloud billing accounts list

# 調べた ID に置き換えて実行する
gcloud billing projects link $PROJECT_ID --billing-account=XXXXXX-XXXXXX-XXXXXX
```

## ④ 使うサービス(API)を有効にする

**意味**: Google Cloud のサービスは、プロジェクトごとに「使う」と宣言してから使います。

```bash
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com
```

| サービス | 役割 |
| --- | --- |
| Cloud Run | アプリを動かす |
| Cloud Build | ソースコードから Docker イメージを作る(`Dockerfile`のマルチステージビルドを実行) |
| Artifact Registry | 作った Docker イメージを保管する |

1〜2分かかることがあります。

## ⑤ ビルド用のサービスアカウントの権限を最小にする

**意味**: ⑥のデプロイでは、Cloud Build が `Dockerfile` から Docker イメージを作ります。そのときに使われるのは、Google が自動で作る **Compute Engine の既定のサービスアカウント**(`<プロジェクト番号>-compute@developer.gserviceaccount.com`)です。ビルドに必要な権限(`roles/run.builder`)だけを与えます。

* **組織の外に作ったプロジェクト**では、このサービスアカウントにプロジェクトのほぼすべてを変更できる**編集者**(`roles/editor`)が自動で付いています。強すぎるので、`roles/run.builder` に置き換えます。
* **組織の中に作ったプロジェクト**では、権限が何も付いていないので、`roles/run.builder` を付与しないとビルドが失敗します。

```bash
PROJECT_NUMBER=$(gcloud projects describe $PROJECT_ID --format="value(projectNumber)")
BUILD_SA="serviceAccount:${PROJECT_NUMBER}-compute@developer.gserviceaccount.com"

# ビルドに必要な権限を付与する
gcloud projects add-iam-policy-binding $PROJECT_ID --member="$BUILD_SA" \
  --role="roles/run.builder" --condition=None

# 編集者が付いていれば外す(付いていない場合はエラーになるが、問題ない)
gcloud projects remove-iam-policy-binding $PROJECT_ID --member="$BUILD_SA" \
  --role="roles/editor" --condition=None

# 権限を確認する(roles/run.builder だけが表示されればよい)
gcloud projects get-iam-policy $PROJECT_ID --flatten="bindings[]" \
  --filter="bindings.members:${PROJECT_NUMBER}-compute@developer.gserviceaccount.com" \
  --format="value(bindings.role)"
```

本アプリは実行時に他の Google Cloud API を呼び出さない(`architecture.md`の「セキュリティアーキテクチャ」参照)ため、Cloud Run の実行時サービスアカウントは既定のものをそのまま使い、専用アカウントは作成しません。

## ⑥ デプロイする

**意味**: 次のことを1つのコマンドでまとめて行います。

1. 手元のソースコードを Google Cloud にアップロードする
2. Cloud Build が `Dockerfile` のマルチステージビルドで Docker イメージを作る(`architecture.md`の「コンテナ化(Docker)」参照)
3. イメージを Artifact Registry に保管する
4. Cloud Run がそのイメージでサーバーを起動し、公開 URL を発行する

**リポジトリのルート**(`cutup-machine/`)で実行してください。

```bash
gcloud run deploy cutup-machine \
  --source . \
  --region asia-northeast1 \
  --memory 512Mi \
  --cpu 1 \
  --min-instances 0 \
  --max-instances 2 \
  --allow-unauthenticated
```

| オプション | 意味 |
| --- | --- |
| `--source .` | 今いるフォルダのソースコード(`Dockerfile`)からビルドする |
| `--memory` / `--cpu` | `architecture.md`の「リソース使用量」(kuromoji辞書の読み込みとテキスト処理を考慮した目安)に合わせる |
| `--min-instances 0` | アクセスがないときはサーバーを0台にして、費用をかけない |
| `--max-instances 2` | アクセスが増えても2台までに抑える |
| `--allow-unauthenticated` | ログインなしで誰でもアクセスできるようにする(一般公開) |

途中で「Artifact Registry のリポジトリを作成しますか?」と聞かれたら `Y` と答えます。

ビルドに数分かかります(kuromoji辞書を含む`npm ci`があるため)。最後に `Service URL: https://cutup-machine-xxxxx-an.a.run.app` のような URL が表示されれば完了です。

> ⚠️ `--allow-unauthenticated` を付けると、URL を知っている人は誰でも使えます。レート制限は送信元IPごとに1分間10リクエストまで(`src/config/limits.ts`)ですが、プロセス内メモリで管理しているため、インスタンスが複数台に増えると台数分だけ上限が実質的に緩くなります(`architecture.md`の「データ永続化戦略」参照)。

## ⑦ 動作を確認する

### 起動確認(既存のDocker CIと同じ確認内容)

`.github/workflows/docker.yml`のローカルDocker起動確認と同じ内容を、Cloud Run上のURLに対して実行します。

```bash
URL=$(gcloud run services describe cutup-machine --region asia-northeast1 --format='value(status.url)')
echo $URL

# 1. 起動確認(Web UIのHTMLが返れば成功)
curl -sf $URL >/dev/null && echo "OK"

# 2. /api/generate の動作確認
curl -sf -X POST $URL/api/generate \
  -H "Content-Type: application/json" \
  -d '{"texts":["吾輩は猫である。名前はまだ無い。"]}' | grep -q '"text"' && echo "OK"
```

### レート制限の確認(送信元IPごとに1分間10リクエストまで)

```bash
# 検証用の不正なボディ(textsが無い)を送る。11回目だけ429になれば、
# Cloud RunのX-Forwarded-Forの付与がsrc/api/middleware/rateLimiter.tsの想定(末尾の値)と一致している
for i in $(seq 1 11); do
  curl -s -o /dev/null -w "%{http_code} " -X POST $URL/api/generate \
    -H 'Content-Type: application/json' -d '{}'
done; echo
```

10回目までは`400`(validation_error)、11回目に`429`が出れば、IPごとの制限が Cloud Run でも正しく効いています。11回目も`400`のままの場合は、`X-Forwarded-For`の取得方法を見直す必要があります(下記「つまずきやすい点」参照)。

### ブラウザでの確認

`$URL` をブラウザで開き、2つ以上の元テキストを入力して文章が生成されること、効果音が再生されることを確かめます。

### ログの確認

うまく動かないときは、サーバーのログを確認します。

```bash
gcloud run services logs read cutup-machine --region asia-northeast1 --limit 50
```

## ⑧ 費用の上限(Spend Cap)を設定する

**意味**: 予期しないアクセスの急増などで、費用が膨らむのを防ぎます。

1. Google Cloud コンソールの「予算とアラート」を開く
2. 「予算を作成」で、対象を「このプロジェクト」と「Cloud Run」にし、種類で **spend cap** を選ぶ
3. 金額を設定する(厳密な上限ではなく超過分も請求されるため、許容額より少し低めにする)

## デプロイ後の運用

| やりたいこと | 方法 |
| --- | --- |
| コードを更新した | ⑥のコマンドをもう一度実行する(新しい版に置き換わる) |
| 一時的に止めたい | `gcloud run services delete cutup-machine --region asia-northeast1`(⑥で再開できる) |

## つまずきやすい点

| 症状 | 対処 |
| --- | --- |
| ⑥でビルドの権限エラーが出る | ⑤の`roles/run.builder`の付与を確認する。それでも出る場合は、エラーに表示されるサービスアカウントとロールを確認し、`gcloud projects add-iam-policy-binding`で付与する |
| レート制限の検証で11回目も`429`にならない | Cloud Runは`X-Forwarded-For`の末尾に実際のクライアントIPを追記して渡すため、`src/api/middleware/rateLimiter.ts`の「末尾の値を使う」実装と整合しているはず。整合していない場合はヘッダーの値を実際にログ出力して確認する |
| 起動はするが辞書の読み込みで時間がかかる/失敗する | `node_modules/kuromoji/dict`(約17MB)がruntimeステージに含まれているか、`--memory`が`architecture.md`の目安(512MB)を下回っていないか確認する |
| プロジェクト ID が使われている | ③で別の ID にする |

## 関連ドキュメント

- `architecture.md` - 「コンテナ化(Docker)」「パフォーマンス要件」「セキュリティアーキテクチャ」
- `development-guidelines.md` - 「Dockerイメージのビルド・ローカル起動」(ローカルでの確認方法)
- `.github/workflows/docker.yml` - Dockerイメージのビルド・起動確認を行うCI
