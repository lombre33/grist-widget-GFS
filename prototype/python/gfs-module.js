// Le module Python `gfs` que le cadre donne aux scripts de la console (contrats 6.4 point 52). Le script lit les tables du document, calcule, et PROPOSE des
// modifications ; il n'écrit rien : `update`, `insert` et `delete` ne font que noter ce que le script voudrait changer, le cadre le rend à GFS à la fin de la
// course, et c'est GFS qui montre l'aperçu, qui écrit au clic « Appliquer » et qui sait revenir en arrière. Ce fichier n'est qu'une chaîne : le texte du module,
// que `engine.js` exécute une fois que Pyodide est prêt. Il ne doit contenir ni accent grave ni `${` (c'est un gabarit JavaScript).
window.GFS_PY = String.raw`
import calendar, copy, datetime, json, math
import js

class GfsError(Exception):
    pass

_texts = {
    "fr": {
        "unknown_table": "Table inconnue : {0}",
        "not_read": "La table {0} n'a pas été lue : appelez d'abord gfs.read({0!r}).",
        "need_frame": "gfs.{0} attend un tableau pandas (DataFrame).",
        "unknown_column": "La table {0} n'a pas de colonne {1}.",
        "id_column": "La colonne id est donnée par Grist : elle ne s'écrit pas.",
        "duplicate_ids": "Le tableau a plusieurs lignes avec le même numéro (id).",
        "unknown_ids": "Ces lignes n'ont jamais été lues dans {0} (utilisez gfs.insert pour en ajouter) : {1}",
        "need_rows": "gfs.insert attend un tableau pandas, une liste de dictionnaires ou un dictionnaire.",
        "need_ids": "gfs.delete attend un numéro, une liste de numéros ou un tableau pandas.",
        "read_failed": "La lecture de {0} a échoué : {1}",
    },
    "en": {
        "unknown_table": "Unknown table: {0}",
        "not_read": "Table {0} was not read: call gfs.read({0!r}) first.",
        "need_frame": "gfs.{0} expects a pandas DataFrame.",
        "unknown_column": "Table {0} has no column {1}.",
        "id_column": "The id column is given by Grist: it cannot be written.",
        "duplicate_ids": "The frame has several rows with the same id.",
        "unknown_ids": "These rows were never read from {0} (use gfs.insert to add rows): {1}",
        "need_rows": "gfs.insert expects a pandas DataFrame, a list of dictionaries or a dictionary.",
        "need_ids": "gfs.delete expects an id, a list of ids or a pandas object.",
        "read_failed": "Reading {0} failed: {1}",
    },
}
_st = {"schema": {}, "lang": "en", "snap": {}, "changes": []}


def _say(key, *args):
    return _texts[_st["lang"]][key].format(*args)


def _begin(schema_json, lang):
    _st["schema"] = {t["name"]: t["columns"] for t in json.loads(schema_json)}
    _st["lang"] = lang if lang in _texts else "en"
    _st["snap"] = {}
    _st["changes"] = []


def _finish():
    out = json.dumps(_st["changes"], allow_nan=False)
    _st["changes"] = []
    return out


def _table(name):
    columns = _st["schema"].get(name)
    if columns is None:
        raise GfsError(_say("unknown_table", name))
    return columns


def _kind(type_):
    return str(type_).split(":")[0]


def tables():
    """Les noms des tables du document."""
    return list(_st["schema"].keys())


def columns(name):
    """Les colonnes d'une table : {nom: type Grist}."""
    return {c["name"]: c["type"] for c in _table(name)}


def _series(pd, index, values, type_):
    if _kind(type_) in ("Date", "DateTime"):
        return pd.to_datetime(pd.Series(values, index=index, dtype="float64"), unit="s")
    return pd.Series(values, index=index)


async def read(name):
    """Lit une table : un tableau pandas dont l'index est le numéro de ligne (id) et dont les colonnes sont celles de Grist (dates en datetime, listes en list)."""
    import pandas as pd
    cols = _table(name)
    try:
        data = json.loads(await js.gfsBridge.read(name))
    except Exception as error:
        raise GfsError(_say("read_failed", name, str(error).replace("Error: ", ""))) from None
    index = pd.Index(data["ids"], name="id")
    frame = pd.DataFrame({c["name"]: _series(pd, index, data["cols"].get(c["name"], []), c["type"]) for c in cols}, index=index)
    snap = frame.copy()
    for c in cols:
        if _kind(c["type"]) in ("ChoiceList", "RefList", "Attachments"):
            snap[c["name"]] = snap[c["name"]].map(lambda v: list(v) if isinstance(v, (list, tuple)) else v)
    _st["snap"][name] = snap
    return frame


def _seconds(value):
    if isinstance(value, datetime.datetime):
        if value.tzinfo is None:
            value = value.replace(tzinfo=datetime.timezone.utc)
        return value.timestamp()
    return float(calendar.timegm(value.timetuple()))


def _cell(value, type_):
    """Une valeur de Python, en ce que GFS sait lire (JSON) : les trous deviennent null, les dates des secondes, les listes des listes."""
    import numpy as np
    import pandas as pd
    if value is None or value is pd.NaT:
        return None
    if isinstance(value, (bool, np.bool_)):
        return bool(value)
    if isinstance(value, (int, np.integer)):
        return int(value)
    if isinstance(value, (float, np.floating)):
        number = float(value)
        return None if math.isnan(number) else number
    if isinstance(value, (datetime.datetime, datetime.date)):
        return _seconds(value)
    if isinstance(value, (list, tuple, set, np.ndarray)):
        return [_cell(item, "Any") for item in value]
    if isinstance(value, str):
        if _kind(type_) in ("Date", "DateTime") and value.strip():
            try:
                return _seconds(pd.Timestamp(value))
            except Exception:
                return value
        return value
    return str(value)


def _same(before, after):
    try:
        return ((before == after) | (before.isna() & after.isna())).tolist()
    except Exception:
        return [(a == b) or (a is None and b is None) for a, b in zip(before.tolist(), after.tolist())]


def update(name, frame):
    """Propose de modifier les cellules qui ont changé dans un tableau lu par gfs.read (rien n'est écrit : GFS montre l'aperçu)."""
    import pandas as pd
    known = {c["name"]: c for c in _table(name)}
    snap = _st["snap"].get(name)
    if snap is None:
        raise GfsError(_say("not_read", name))
    if not isinstance(frame, pd.DataFrame):
        raise GfsError(_say("need_frame", "update"))
    unknown = [c for c in frame.columns if c not in known]
    if unknown:
        raise GfsError(_say("unknown_column", name, ", ".join(str(c) for c in unknown)))
    if not frame.index.is_unique:
        raise GfsError(_say("duplicate_ids"))
    strangers = [i for i in frame.index if i not in snap.index]
    if strangers:
        raise GfsError(_say("unknown_ids", name, ", ".join(str(i) for i in strangers[:5])))
    changed = {}
    ids = frame.index.tolist()
    for column in frame.columns:
        after = frame[column]
        before = snap.loc[frame.index, column]
        for rid, same in zip(ids, _same(before, after)):
            if not same:
                changed.setdefault(int(rid), {})[str(column)] = _cell(after.loc[rid], known[column]["type"])
    if changed:
        _st["changes"].append({"kind": "update", "table": name, "rows": [{"id": rid, "values": values} for rid, values in changed.items()]})
    return len(changed)


def insert(name, rows):
    """Propose d'ajouter des lignes : un tableau pandas, une liste de dictionnaires ou un dictionnaire (une ligne)."""
    import pandas as pd
    known = {c["name"]: c for c in _table(name)}
    if isinstance(rows, pd.DataFrame):
        records = rows.to_dict("records")
    elif isinstance(rows, dict):
        records = [rows]
    elif isinstance(rows, (list, tuple)) and all(isinstance(r, dict) for r in rows):
        records = list(rows)
    else:
        raise GfsError(_say("need_rows"))
    out = []
    for record in records:
        if "id" in record:
            raise GfsError(_say("id_column"))
        unknown = [k for k in record if k not in known]
        if unknown:
            raise GfsError(_say("unknown_column", name, ", ".join(str(k) for k in unknown)))
        out.append({str(k): _cell(v, known[k]["type"]) for k, v in record.items()})
    if out:
        _st["changes"].append({"kind": "insert", "table": name, "rows": out})
    return len(out)


def delete(name, ids):
    """Propose de supprimer des lignes, par leur numéro (id) : un numéro, une liste, un index ou un tableau pandas lu par gfs.read."""
    import pandas as pd
    _table(name)
    if isinstance(ids, pd.DataFrame):
        ids = ids.index
    elif isinstance(ids, (int, float)) and not isinstance(ids, bool):
        ids = [ids]
    try:
        wanted = sorted({int(i) for i in ids})
    except Exception:
        raise GfsError(_say("need_ids")) from None
    if wanted:
        _st["changes"].append({"kind": "delete", "table": name, "ids": wanted})
    return len(wanted)
`;
