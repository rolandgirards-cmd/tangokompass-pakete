<?php
/* TangoKompass: gibt eine fertige Seite aus /workshops/ oder /termine/ aus und laesst dabei
   vergangene Termine weg. Die index.html-Dateien bleiben unveraendert auf dem Server.
   Geht etwas schief, kommt die Seite genau so, wie sie in der Datei steht.
   Abschalten: die .htaccess in /workshops/ bzw. /termine/ umbenennen. */
ini_set('display_errors', '0');
date_default_timezone_set('Europe/Berlin');

$pfad = parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH);
if (!is_string($pfad) || !preg_match('~^/((?:workshops|termine)/(?:[a-z0-9-]+/)*)(?:index\.html)?$~D', $pfad, $m)
    || !is_file($datei = __DIR__ . '/' . $m[1] . 'index.html')) {
    http_response_code(404);
    exit('Seite nicht gefunden');
}
$heute = date('Y-m-d');
$roh = file_get_contents($datei);
$aus = null;
try {
    $aus = $m[1] === 'workshops/' ? tk_workshops($roh, $heute) : tk_termine($roh, $heute);
} catch (Throwable $e) {
    error_log('tk-seite: ' . $e->getMessage());
}
if (!is_string($aus) || !str_contains($aus, '</html>')) $aus = $roh;

// Aenderungsdatum: neue Datei oder neuer Tag, je nachdem, was spaeter ist
$zeit = max(filemtime($datei), filemtime(__FILE__), $aus === $roh ? 0 : strtotime('today'));
header('Content-Type: text/html; charset=UTF-8');
header('Cache-Control: public, max-age=600');
header('Last-Modified: ' . gmdate('D, d M Y H:i:s', $zeit) . ' GMT');
if (strtotime($_SERVER['HTTP_IF_MODIFIED_SINCE'] ?? '') >= $zeit) { http_response_code(304); exit; }
echo $aus;

function tk_ersetze(string $muster, callable $neu, string $h): string {
    $r = preg_replace_callback($muster, $neu, $h, 1);
    if ($r === null) throw new RuntimeException('Muster: ' . preg_last_error_msg());
    return $r;
}

function tk_termine(string $h, string $heute): string {
    if (!preg_match('~(<ul class="termine" id="kommend">)(.*?)(</ul>)~s', $h, $k, PREG_OFFSET_CAPTURE)) return $h;
    preg_match_all('~<li class="termin[ "].*?</li>~s', $k[2][0], $li);
    $da = $alt = []; $n = $ok = 0;
    foreach ($li[0] as $x) {
        if (!preg_match('~ data-ende="(\d{4}-\d\d-\d\d)" data-status="(\w+)"~', $x, $a)) return $h;
        if ($a[1] < $heute) { $alt[] = $x; continue; }
        $da[] = $x;
        if (!str_starts_with($x, '<li class="termin abgesagt')) { $n++; $ok += $a[2] === 'ok'; }
    }
    if (!$alt) return $h;
    $neu = $da ? implode('', $da) : '<li class="leer">Zurzeit sind hier keine kommenden Termine bekannt.</li>';
    $h = substr_replace($h, $neu, $k[2][1], strlen($k[2][0]));
    // Vergangene ins Archiv, falls die Seite eines hat
    $h = tk_ersetze('~(<ul class="termine" id="archiv">)(<li class="leer">.*?</li>)?~s',
        fn($a) => $a[1] . implode('', array_reverse($alt)), $h);
    $zahl = $n === 0 ? 'Zurzeit keine kommenden Termine'
        : ($n === 1 ? '1 kommender Termin' . ($ok ? ', bestätigt' : '') : "$n kommende Termine, davon $ok bestätigt");
    $h = tk_ersetze('~(<p class="profil-meta">)[^·<]*( · Stand )~u', fn($a) => $a[1] . $zahl . $a[2], $h);
    $h = tk_ersetze('~(<meta name="description" content=")\d+ kommende ~', fn($a) => $a[1] . ($n > 1 ? "$n kommende " : 'Kommende '), $h);
    return tk_ersetze('~<script type="application/ld\+json">(.*?)</script>\n?~s', function ($a) use ($heute) {
        $j = json_decode($a[1], true, 64, JSON_THROW_ON_ERROR);
        $j['itemListElement'] = array_values(array_filter($j['itemListElement'], fn($x) => $x['item']['endDate'] >= $heute));
        foreach ($j['itemListElement'] as $i => &$x) $x['position'] = $i + 1;
        unset($x);
        if (!$j['numberOfItems'] = count($j['itemListElement'])) return '';
        return '<script type="application/ld+json">' . json_encode($j, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_THROW_ON_ERROR) . "</script>\n";
    }, $h);
}

function tk_workshops(string $h, string $heute): string {
    if (!preg_match('~<!--tk-liste-->(.*?)<!--/tk-liste-->~s', $h, $k, PREG_OFFSET_CAPTURE)) return $h;
    preg_match_all('~<h2 class="month">.*?</h2>|<article class="card" data-ende="([\d-]+)">.*?</article>~s', $k[1][0], $t, PREG_SET_ORDER);
    $teile = []; $monat = ''; $z = 0;
    foreach ($t as $x) {
        if (!isset($x[1])) { $monat = $x[0]; continue; }
        if ($x[1] < $heute) continue;
        if ($monat) { $teile[] = $monat; $monat = ''; }
        $teile[] = $x[0];
        if (++$z === 100) break;
    }
    if (!$z) return $h;
    $h = substr_replace($h, "\n" . implode("\n", $teile) . "\n", $k[1][1], strlen($k[1][0]));
    // Zahlen der Einleitung aus derselben Datei, die auch die Suche benutzt
    $js = file_get_contents(__DIR__ . '/data/termine.js');
    $a = strpos($js, '[');
    $alle = json_decode(substr($js, $a, strrpos($js, ']') + 1 - $a), true, 16, JSON_THROW_ON_ERROR);
    $up = array_filter($alle, fn($d) => $d['e'] >= $heute);
    $mon = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
    [$y, $mo, $ta] = explode('-', $heute);
    $tsd = fn($n) => number_format($n, 0, ',', '.');
    $werte = ['datum' => (int)$ta . '. ' . $mon[$mo - 1] . ' ' . $y, 'kommend' => $tsd(count($up)),
        'laender' => count(array_filter(array_unique(array_column($up, 'co')))),
        'de' => $tsd(count(array_filter($up, fn($d) => $d['co'] === 'Deutschland')))];
    foreach ($werte as $n => $w) $h = tk_ersetze('~(<span data-tk="' . $n . '">)[^<]*~', fn($a) => $a[1] . $w, $h);
    $h = tk_ersetze('~(<meta name="description" content="[^"]*?: )[\d.]+( kommende)~', fn($a) => $a[1] . $werte['kommend'] . $a[2], $h);
    return tk_ersetze('~(id="count" aria-live="polite"><strong>)\d+~', fn($a) => $a[1] . count($up), $h);
}
