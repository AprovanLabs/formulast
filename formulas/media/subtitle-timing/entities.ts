// Common HTML named character references: the HTML 4 set (Latin-1, Greek, punctuation,
// math, arrows) with frequent aliases, currency signs, and Central European letters.
// Each group is a hexadecimal code point and the names of consecutive characters.
const TABLE =
  '9:Tab NewLine;21:excl QUOT;22:quot num dollar percnt AMP;26:amp apos lpar rpar ast plus comma;2e:period sol;3a:colon semi LT;3c:lt equals GT;3e:gt quest commat;5b:lsqb bsol rsqb Hat lowbar grave;7b:lbrace;7b:lcub verbar;7c:vert rbrace;7d:rcub;a0:nbsp iexcl cent pound curren yen brvbar sect uml COPY;a9:copy ordf laquo not shy REG;ae:reg macr deg plusmn;b1:pm sup2 sup3 acute micro para centerdot;b7:middot cedil sup1 ordm raquo frac14 frac12;bd:half frac34 iquest Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash Ugrave Uacute Ucirc Uuml Yacute THORN szlig agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml igrave iacute icirc iuml eth ntilde ograve oacute ocirc otilde ouml div;f7:divide oslash ugrave uacute ucirc uuml yacute thorn yuml Amacr amacr Abreve abreve Aogon aogon Cacute cacute;10c:Ccaron ccaron Dcaron dcaron Dstrok dstrok Emacr emacr;118:Eogon eogon Ecaron ecaron;11e:Gbreve gbreve;130:Idot imath;131:inodot;141:Lstrok lstrok Nacute nacute;147:Ncaron ncaron;150:Odblac odblac OElig oelig;158:Rcaron rcaron Sacute sacute;15e:Scedil scedil Scaron scaron;164:Tcaron tcaron;16e:Uring uring Udblac udblac;178:Yuml Zacute zacute Zdot zdot Zcaron zcaron;192:fnof;2c6:circ;2dc:tilde;391:Alpha Beta Gamma Delta Epsilon Zeta Eta Theta Iota Kappa Lambda Mu Nu Xi Omicron Pi Rho;3a3:Sigma Tau Upsilon Phi Chi Psi Omega;3a9:ohm;3b1:alpha beta gamma delta epsi;3b5:epsilon zeta eta theta iota kappa lambda mu nu xi omicron pi rho sigmaf;3c2:sigmav sigma tau upsi;3c5:upsilon phi chi psi omega;3d1:thetasym;3d1:thetav upsih;3d5:phiv piv;3f5:epsiv;2002:ensp emsp emsp13 emsp14;2007:numsp puncsp thinsp VeryThinSpace;200a:hairsp ZeroWidthSpace zwnj zwj lrm rlm dash;2010:hyphen;2013:ndash mdash horbar;2018:lsquo rsquo;2019:rsquor lsquor;201a:sbquo;201c:ldquo rdquo;201d:rdquor bdquo;201e:ldquor;2020:dagger Dagger bull;2025:nldr hellip;2026:mldr;2030:permil;2032:prime Prime;2039:lsaquo rsaquo;203e:oline;2044:frasl;205f:MediumSpace NoBreak;20ac:euro;2105:incare;2111:image;2116:numero copysr weierp;211c:real;2122:TRADE;2122:trade;2127:mho;2135:alefsym;2135:aleph;2153:frac13 frac23 frac15 frac25 frac35 frac45 frac16 frac56 frac18 frac38 frac58 frac78;2190:LeftArrow;2190:larr UpArrow;2191:uarr RightArrow;2192:rarr DownArrow;2193:darr LeftRightArrow;2194:harr UpDownArrow nwarr nearr searr swarr;21a6:mapsto;21b5:crarr;21d0:DoubleLeftArrow;21d0:lArr DoubleUpArrow;21d1:uArr DoubleRightArrow;21d2:rArr DoubleDownArrow;21d3:dArr DoubleLeftRightArrow;21d4:hArr;2200:forall;2202:part exist;2205:empty;2205:emptyv;2207:nabla in;2208:isin notin;220b:ni;220f:prod;2211:sum minus mnplus;2213:mp;2217:lowast;221a:Sqrt;221a:radic;221d:prop;221d:varpropto infin;2220:ang;2227:and or cap cup Integral;222b:int;2234:there4;2234:therefore becaus;2235:because ratio;223c:sim;2245:cong;2248:approx;2248:asymp;2260:ne equiv;2264:le;2264:leq ge;2265:geq;226a:ll gg;226e:nlt ngt nle nge;2282:sub sup nsub nsup sube supe;2295:oplus;2297:otimes;22a5:perp;22c5:sdot;2308:lceil rceil lfloor rfloor;25a1:squ;25a1:square;25ca:loz;25ca:lozenge;2605:starf star;260e:phone;2640:female;2642:male;2660:spades;2663:clubs;2665:hearts diams;266a:sung;266d:flat natural sharp;2713:check;2717:cross;2736:sext;27e8:lang rang';

let names: Map<string, string> | undefined;

/** The character a case-sensitive name such as "mdash" stands for. */
export function entity(name: string): string | undefined {
  if (!names) {
    names = new Map();
    for (const g of TABLE.split(';')) {
      const [hex, list] = g.split(':');
      let c = Number.parseInt(hex, 16);
      for (const n of list.split(' ')) names.set(n, String.fromCharCode(c++));
    }
  }
  return names.get(name);
}

/** What browsers show for numeric references 128 to 159. */
export const C1 = [
  8364, 129, 8218, 402, 8222, 8230, 8224, 8225, 710, 8240, 352, 8249, 338, 141, 381, 143, 144, 8216,
  8217, 8220, 8221, 8226, 8211, 8212, 732, 8482, 353, 8250, 339, 157, 382, 376,
];
