# Word Atlas

Explorable maps of the words we use to describe people and places: which mean the same thing, which pull against each other, which go well together, and which ones an AI will quietly bring along when you use them.

- **Personality map:** 710 traits around 12 character archetypes.
- **Setting map:** 497 traits for places and worlds around 12 setting archetypes.
- **Character maker:** build characters from traits, or generate a cast. Not tied to any genre or setting.

Everything is a single offline HTML page. Characters are saved only in your own browser.

## Use it

Open the published site, or open the files in `docs/` straight from disk.

The data is in `docs/data/` as JSON. Each trait has:

| Field | Meaning |
|---|---|
| `similar`, `complementary`, `opposing` | Linked traits, strongest first |
| `strength` | 1 to 5 for each link |
| `pulls` | The 8 traits an embedding model associates most with this one |
| `association` | 0 to 100 for each linked trait: how close the pair is compared with every possible pair |
| `contrast` | "Goes well with" links the model rates as weakly associated, so an AI won't pair them unless asked |
| `archetypes` | Up to 3 closest archetypes, with a fit score |

## Change it

Edit the `.txt` files in each folder, then run:

```sh
node build.mjs     # builds all three tools into docs/
node serve.mjs     # preview at http://localhost:8040
```

Needs Node 20 or later.

- **Setting map:** run `./fetch-sources.sh` once first, to download the two thesauruses (about 34 MB).
- **Associations:** scores are cached in each map's `embeddings.json`, so rebuilding works anywhere. New or renamed traits need the embedding model, which currently runs only on Apple Silicon with MLX: a Python with `mlx` and `mlx_lm`, plus the `majentik/Qwen3-Embedding-0.6B-MLX-4bit` model from Hugging Face. Point `EMBED_PYTHON` at that Python. Without it the build still finishes, but leaves association data out.

## How it was made

The thesauruses decide what kind of link two words have, and the model decides how strongly people connect them. Links that go well together, and many of the personality links, were written by hand. See [CREDITS.md](CREDITS.md).

## License

MIT, for the code and the trait data written for this project. See [LICENSE](LICENSE).

The parts that come from WordNet stay under CC BY 4.0, which means keeping its credit when you reuse the data. [CREDITS.md](CREDITS.md) has the wording.
