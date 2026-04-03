const initSqlJs = require('sql.js');
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcryptjs');

const DB_PATH = path.join(__dirname, 'data', 'icca.db');
let db;

// sql.js wrapper to provide better-sqlite3-like API
class DB {
  constructor(sqlDb) { this._db = sqlDb; }

  run(sql, params = []) {
    this._db.run(sql, params);
    this._save();
    return { lastInsertRowid: this._db.exec("SELECT last_insert_rowid() as id")[0]?.values[0][0] || 0 };
  }

  get(sql, params = []) {
    const stmt = this._db.prepare(sql);
    stmt.bind(params);
    if (stmt.step()) {
      const cols = stmt.getColumnNames();
      const vals = stmt.get();
      stmt.free();
      const row = {};
      cols.forEach((c, i) => row[c] = vals[i]);
      return row;
    }
    stmt.free();
    return null;
  }

  all(sql, params = []) {
    const stmt = this._db.prepare(sql);
    stmt.bind(params);
    const rows = [];
    const cols = stmt.getColumnNames();
    while (stmt.step()) {
      const vals = stmt.get();
      const row = {};
      cols.forEach((c, i) => row[c] = vals[i]);
      rows.push(row);
    }
    stmt.free();
    return rows;
  }

  exec(sql) {
    this._db.run(sql);
    this._save();
  }

  _save() {
    const data = this._db.export();
    const buffer = Buffer.from(data);
    fs.writeFileSync(DB_PATH, buffer);
  }
}

async function initDB() {
  const SQL = await initSqlJs();
  let sqlDb;

  if (fs.existsSync(DB_PATH)) {
    const buffer = fs.readFileSync(DB_PATH);
    sqlDb = new SQL.Database(buffer);
  } else {
    sqlDb = new SQL.Database();
  }

  db = new DB(sqlDb);

  // Schema
  db.exec(`
    CREATE TABLE IF NOT EXISTS admin_users (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT NOT NULL UNIQUE, password TEXT NOT NULL, created_at TEXT DEFAULT (datetime('now','localtime')));
    CREATE TABLE IF NOT EXISTS members (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, company TEXT DEFAULT '', role TEXT DEFAULT '대표이사', batch TEXT DEFAULT '', phone TEXT DEFAULT '', email TEXT DEFAULT '', status TEXT DEFAULT '활동', created_at TEXT DEFAULT (datetime('now','localtime')));
    CREATE TABLE IF NOT EXISTS notices (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, type TEXT DEFAULT '일반', content TEXT DEFAULT '', date TEXT NOT NULL, views INTEGER DEFAULT 0, created_at TEXT DEFAULT (datetime('now','localtime')));
    CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, start_date TEXT NOT NULL, end_date TEXT, location TEXT DEFAULT '', capacity INTEGER DEFAULT 100, status TEXT DEFAULT '예정', description TEXT DEFAULT '', created_at TEXT DEFAULT (datetime('now','localtime')));
    CREATE TABLE IF NOT EXISTS gallery_albums (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, date TEXT NOT NULL, created_at TEXT DEFAULT (datetime('now','localtime')));
    CREATE TABLE IF NOT EXISTS gallery_photos (id INTEGER PRIMARY KEY AUTOINCREMENT, album_id INTEGER NOT NULL, filename TEXT NOT NULL, created_at TEXT DEFAULT (datetime('now','localtime')));
    CREATE TABLE IF NOT EXISTS inquiries (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, phone TEXT DEFAULT '', email TEXT DEFAULT '', type TEXT DEFAULT '기타 문의', content TEXT NOT NULL, status TEXT DEFAULT '대기', reply TEXT DEFAULT '', created_at TEXT DEFAULT (datetime('now','localtime')));
    CREATE TABLE IF NOT EXISTS officers (id INTEGER PRIMARY KEY AUTOINCREMENT, position TEXT NOT NULL, name TEXT NOT NULL, company TEXT DEFAULT '', batch TEXT DEFAULT '', photo TEXT DEFAULT '', term TEXT DEFAULT '', sort_order INTEGER DEFAULT 0, created_at TEXT DEFAULT (datetime('now','localtime')));
    CREATE TABLE IF NOT EXISTS committees (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, chair_name TEXT DEFAULT '', member_count INTEGER DEFAULT 0, description TEXT DEFAULT '', created_at TEXT DEFAULT (datetime('now','localtime')));
    CREATE TABLE IF NOT EXISTS dues (id INTEGER PRIMARY KEY AUTOINCREMENT, member_id INTEGER, year INTEGER NOT NULL, amount INTEGER DEFAULT 50000, paid_date TEXT, status TEXT DEFAULT '미납', created_at TEXT DEFAULT (datetime('now','localtime')));
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
    CREATE TABLE IF NOT EXISTS sms_history (id INTEGER PRIMARY KEY AUTOINCREMENT, type TEXT DEFAULT 'SMS', subject TEXT DEFAULT '', target TEXT DEFAULT '', sent_count INTEGER DEFAULT 0, success_count INTEGER DEFAULT 0, created_at TEXT DEFAULT (datetime('now','localtime')));
    CREATE TABLE IF NOT EXISTS join_requests (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, batch TEXT DEFAULT '', company TEXT DEFAULT '', phone TEXT DEFAULT '', email TEXT DEFAULT '', status TEXT DEFAULT '대기', created_at TEXT DEFAULT (datetime('now','localtime')));
    CREATE TABLE IF NOT EXISTS batches (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, description TEXT DEFAULT '', created_at TEXT DEFAULT (datetime('now','localtime')));
  `);

  // Seed
  seed();
  return db;
}

function seed() {
  if (db.get('SELECT COUNT(*) as c FROM admin_users').c === 0) {
    db.run('INSERT INTO admin_users (username, password) VALUES (?, ?)', ['admin', bcrypt.hashSync('admin', 10)]);
  }

  if (db.get('SELECT COUNT(*) as c FROM members').c === 0) {
    const members = [
      ['김성훈','(주)테크솔루션','대표이사','25기','010-1234-5671','kim@techsol.kr','활동'],
      ['이미영','미래식품(주)','대표이사','25기','010-1234-5672','lee@miraefood.kr','활동'],
      ['박준혁','(주)그린에너지','대표이사','25기','010-1234-5673','park@greenenergy.kr','활동'],
      ['정수진','디자인라인(주)','대표이사','25기','010-1234-5674','jung@designline.kr','활동'],
      ['최동원','(주)한빛전자','대표이사','24기','010-2345-6781','choi@hanbit.kr','활동'],
      ['강현우','스마트물류(주)','대표이사','24기','010-2345-6782','kang@smartlog.kr','활동'],
      ['윤서연','(주)바이오팜','대표이사','24기','010-2345-6783','yoon@biopharm.kr','휴면'],
      ['임재호','건설이앤씨(주)','대표이사','24기','010-2345-6784','lim@encconst.kr','활동'],
      ['한지민','(주)뷰티코리아','대표이사','23기','010-3456-7891','han@beautykorea.kr','활동'],
      ['서영호','대한기계(주)','대표이사','23기','010-3456-7892','seo@daehanmech.kr','활동'],
      ['오민석','(주)IT플러스','대표이사','23기','010-3456-7893','oh@itplus.kr','활동'],
      ['조은혜','패션앤스타일(주)','대표이사','23기','010-3456-7894','cho@fashionstyle.kr','탈퇴'],
      ['배상우','(주)오토파츠','대표이사','22기','010-4567-8901','bae@autoparts.kr','활동'],
      ['류지현','코스메디(주)','대표이사','22기','010-4567-8902','ryu@cosmedi.kr','활동'],
      ['송태영','(주)푸드테크','대표이사','22기','010-4567-8903','song@foodtech.kr','활동'],
      ['신동훈','에스엠소재(주)','대표이사','22기','010-4567-8904','shin@smmaterial.kr','휴면'],
      ['문정아','(주)클린환경','대표이사','21기','010-5678-9011','moon@cleanenv.kr','활동'],
      ['장원석','디지털미디어(주)','대표이사','21기','010-5678-9012','jang@digimedia.kr','활동'],
      ['권나영','(주)헬스케어','대표이사','21기','010-5678-9013','kwon@healthcare.kr','활동'],
      ['안병철','삼성특수강(주)','대표이사','21기','010-5678-9014','ahn@sssteel.kr','활동'],
    ];
    members.forEach(m => db.run('INSERT INTO members (name,company,role,batch,phone,email,status) VALUES (?,?,?,?,?,?,?)', m));
  }

  if (db.get('SELECT COUNT(*) as c FROM notices').c === 0) {
    [['2026년 정기총회 개최 안내','중요','2026-03-10',328],['제26기 아카데미 입학 안내','모집','2026-03-05',256],['2026년 연회비 납부 안내','안내','2026-02-20',412],['동문 기업 할인 제휴 안내 (신규 5곳)','일반','2026-02-15',189],['제25기 수료식 사진 업로드 안내','일반','2026-02-01',145],['2026년 사업계획(안) 공유','일반','2026-01-20',201],['신년 하례회 참석 안내','안내','2026-01-05',367]].forEach(n => db.run('INSERT INTO notices (title,type,date,views) VALUES (?,?,?,?)', n));
  }

  if (db.get('SELECT COUNT(*) as c FROM events').c === 0) {
    [['2026년 정기총회','2026-03-28','2026-03-28','서울 코엑스 컨퍼런스룸',200,'예정'],['해외 경영연수 (베트남)','2026-04-15','2026-04-19','베트남 호치민/하노이',40,'예정'],['춘계 골프대회','2026-05-10','2026-05-10','이천 사우스스프링스CC',80,'예정'],['CEO 경영혁신 세미나','2026-06-20','2026-06-20','여의도 전경련회관',150,'예정'],['제25기 수료식','2026-01-15','2026-01-15','서울 롯데호텔',300,'완료']].forEach(e => db.run('INSERT INTO events (title,start_date,end_date,location,capacity,status) VALUES (?,?,?,?,?,?)', e));
  }

  if (db.get('SELECT COUNT(*) as c FROM gallery_albums').c === 0) {
    [['제25기 수료식','2026-01-15'],['신년 하례회','2026-01-10'],['해외 연수 (일본)','2025-10-20'],['추계 골프대회','2025-09-15'],['CEO 경영세미나','2025-08-20'],['하계 워크숍','2025-07-10']].forEach(g => db.run('INSERT INTO gallery_albums (title,date) VALUES (?,?)', g));
  }

  if (db.get('SELECT COUNT(*) as c FROM inquiries').c === 0) {
    [['정민호','가입 문의','26기 수료자인데 동문회 가입은 어떻게 하나요?','대기','','2026-03-14'],['김영수','행사 문의','정기총회 참석 시 주차 가능한가요?','대기','','2026-03-12'],['박미선','협력 제안','동문 기업 대상 세무 컨설팅 제휴를 제안합니다.','대기','','2026-03-10'],['이상민','가입 문의','24기 수료자입니다. 연회비 안내 부탁드립니다.','완료','연회비는 5만원이며 계좌이체로 납부 가능합니다.','2026-03-05'],['최하늘','기타 문의','동문 명부 업데이트 요청합니다.','완료','업데이트 완료되었습니다.','2026-02-28']].forEach(q => db.run('INSERT INTO inquiries (name,type,content,status,reply,created_at) VALUES (?,?,?,?,?,?)', q));
  }

  if (db.get('SELECT COUNT(*) as c FROM officers').c === 0) {
    [['총동문회장','홍길동','(주)한국산업','2025-2027',1],['수석부회장','김대표','대표기업(주)','2025-2027',2],['부회장','이사장','(주)이사장그룹','2025-2027',3],['부회장','박경영','경영컨설팅(주)','2025-2027',4],['감사','최감사','(주)최감사회계','2025-2027',5]].forEach(o => db.run('INSERT INTO officers (position,name,company,term,sort_order) VALUES (?,?,?,?,?)', o));
  }

  if (db.get('SELECT COUNT(*) as c FROM committees').c === 0) {
    [['총무위원회','김총무',8,'운영, 재무, 회계'],['기획위원회','이기획',6,'행사 기획, 진행'],['교육위원회','박교육',7,'세미나, 연수'],['회원위원회','최회원',5,'회원 관리, 복지'],['대외협력위원회','강협력',6,'대외 교류, MOU'],['사회공헌위원회','정공헌',5,'봉사, 장학']].forEach(c => db.run('INSERT INTO committees (name,chair_name,member_count,description) VALUES (?,?,?,?)', c));
  }

  if (db.get('SELECT COUNT(*) as c FROM settings').c === 0) {
    [['site_name','ICCA 총동문회'],['subtitle','중소기업 대표자 아카데미'],['phone','02-1234-5678'],['email','info@icca-alumni.or.kr'],['address','서울특별시 강남구 테헤란로 123 동문빌딩 8층 ICCA 총동문회 사무국'],['dues_amount','50000'],['current_batch','26기'],['hero_title','함께 성장하는 중소기업 대표자들의 네트워크'],['hero_desc','ICCA 총동문회는 중소기업 대표자 아카데미를 수료한 CEO들의 교류와 협력을 위한 플랫폼입니다. 경영 역량 강화와 비즈니스 네트워킹을 통해 함께 성장합니다.'],['banner_text','[안내] 2026년 제26기 중소기업 대표자 아카데미 입학 안내 |||[공지] 2026년 정기총회 일정 안내 (3월 28일) |||[모집] 해외 경영연수 참가자 모집 (4월 베트남) |||[축하] 제25기 수료를 축하합니다!']].forEach(s => db.run('INSERT INTO settings (key,value) VALUES (?,?)', s));
  }

  if (db.get('SELECT COUNT(*) as c FROM batches').c === 0) {
    [['25기','2025년 수료'],['24기','2024년 수료'],['23기','2023년 수료'],['22기','2022년 수료'],['21기','2021년 수료']].forEach(b => db.run('INSERT INTO batches (name,description) VALUES (?,?)', b));
  }

  if (db.get('SELECT COUNT(*) as c FROM dues').c === 0) {
    const allMembers = db.all('SELECT id FROM members');
    allMembers.forEach((m, i) => {
      const paid = i % 4 !== 2;
      db.run('INSERT INTO dues (member_id,year,amount,paid_date,status) VALUES (?,?,?,?,?)',
        [m.id, 2026, 50000, paid ? `2026-0${1 + (i % 3)}-${String(10 + i).padStart(2, '0')}` : null, paid ? '납부' : '미납']);
    });
  }
}

module.exports = { initDB, getDB: () => db };
