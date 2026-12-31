import base64, os
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
b64 = lambda f: base64.b64encode(open(f, 'rb').read()).decode()
P = [('amir','Amir Attieh'),('karim-issa','Karim Issa'),('zeid','Zeid Saleh'),('abdelkarim','Abdelkarim Jawhar'),('daniel','Daniel Amhaz'),('rami','Rami Hemade'),('anthony','Anthony Al Khoury'),('mohammed','Mohammed Takesh'),('adam-shamy','Adam Shamy'),('aram','Aram Kenderjian'),('jude','Jude Khalil Najjar'),('mahdi','Mahdi Chehab'),('karim-banna','Karim El Banna'),('haysam','Haysam Nesr'),('adam-messelmani','Adam Messelmani'),('farouk','Farouk El Hassan'),('kareem','Kareem Al Zaim')]
P.sort(key=lambda x: x[1].lower())
R = "I II III IV V VI VII VIII IX X XI XII XIII XIV XV XVI XVII".split()
cards = ''.join(
    f'<article class="card glass reveal" style="--d:{i*45}ms"><div class="ph"><img loading="lazy" src="data:image/jpeg;base64,{b64(f"img/{s}.jpg")}" alt="{n}"></div>'
    f'<div class="meta"><span class="num">{R[i]}</span><h3>{n}</h3><span class="rule"></span></div></article>\n'
    for i, (s, n) in enumerate(P))
html = (open('src/template.html').read()
        .replace('%%CARDS%%', cards)
        .replace('%%POSTER%%', b64('img/poster.jpg'))
        .replace('%%GAME%%', open('src/game.html').read())
        .replace('%%GAMEJS%%', open('src/game.js').read())
        .replace('%%VIDEO%%', b64('video.mp4')))
open('index.html', 'w').write(html)
print(len(html) // 1024, 'KB')
