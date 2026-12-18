const ExcelJS = require('exceljs');
const db = require('../config/db');
const ticketModel = require('../models/ticketModel');
const { writeAuditLog } = require('../utils/auditLog');

function safeExcelText(value) {
  if (typeof value !== 'string') return value ?? '';
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

async function loadReportData() {
  const result = await db.query(
    `SELECT t.id, t.ticket_number, t.ticket_type, t.subject, t.department, t.nama_aset,
            t.detail_permintaan, t.deskripsi_gangguan, t.description, t.status,
            t.priority, t.created_at, t.due_at, u.name AS creator_name,
            COALESCE(tech.name, a.name) AS assigned_name,
            category.name AS category_name
     FROM tickets t
     LEFT JOIN users u ON u.id = t.created_by
     LEFT JOIN users a ON a.id = t.assigned_to
     LEFT JOIN technicians tech ON tech.id = t.assigned_technician_id
       OR (t.assigned_technician_id IS NULL AND tech.user_id = t.assigned_to)
     LEFT JOIN ticket_categories category ON category.id = t.category_id
     WHERE t.validation_status = 'approved'
     ORDER BY t.created_at DESC`
  );
  return result.rows;
}

exports.getTicketsReport = async (req, res) => {
  try {
    const rows = await loadReportData();
    res.json({ success: true, count: rows.length, data: rows });
  } catch (error) {
    console.error('Error loading ticket report:', error.message);
    res.status(500).json({ success: false, message: 'Gagal mengambil laporan tiket' });
  }
};

exports.getStatistics = async (req, res) => {
  try {
    const [totals, byStatus, byType] = await Promise.all([
      ticketModel.getTicketStatistics(),
      db.query("SELECT status, COUNT(*)::int AS count FROM tickets WHERE validation_status = 'approved' GROUP BY status ORDER BY status"),
      db.query("SELECT ticket_type, COUNT(*)::int AS count FROM tickets WHERE validation_status = 'approved' GROUP BY ticket_type ORDER BY ticket_type")
    ]);
    res.json({ success: true, data: { ...totals, byStatus: byStatus.rows, byType: byType.rows } });
  } catch (error) {
    console.error('Error loading ticket statistics:', error.message);
    res.status(500).json({ success: false, message: 'Gagal mengambil statistik tiket' });
  }
};

exports.exportTicketsToExcel = async (req, res) => {
  try {
    const tickets = await loadReportData();
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'PT XYZ Helpdesk';
    const worksheet = workbook.addWorksheet('Laporan Tiket');
    worksheet.columns = [
      { header: 'Nomor Tiket', key: 'ticket_number', width: 23 },
      { header: 'Jenis', key: 'ticket_type', width: 14 },
      { header: 'Subjek', key: 'subject', width: 34 },
      { header: 'Departemen', key: 'department', width: 20 },
      { header: 'Aset', key: 'nama_aset', width: 24 },
      { header: 'Deskripsi', key: 'details', width: 48 },
      { header: 'Status', key: 'status', width: 16 },
      { header: 'Prioritas', key: 'priority', width: 14 },
      { header: 'Dibuat oleh', key: 'creator_name', width: 24 },
      { header: 'Dibuat pada', key: 'created_at', width: 23 },
      { header: 'Kategori', key: 'category_name', width: 22 },
      { header: 'PIC', key: 'assigned_name', width: 24 },
      { header: 'Batas SLA', key: 'due_at', width: 23 }
    ];
    worksheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    worksheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1D4ED8' } };
    tickets.forEach((ticket) => worksheet.addRow({
      ticket_number: safeExcelText(ticket.ticket_number),
      ticket_type: safeExcelText(ticket.ticket_type),
      subject: safeExcelText(ticket.subject),
      department: safeExcelText(ticket.department),
      nama_aset: safeExcelText(ticket.nama_aset),
      details: safeExcelText(ticket.detail_permintaan || ticket.deskripsi_gangguan || ticket.description || ''),
      status: safeExcelText(ticket.status),
      priority: safeExcelText(ticket.priority),
      creator_name: safeExcelText(ticket.creator_name),
      created_at: ticket.created_at ? new Date(ticket.created_at).toLocaleString('id-ID') : '',
      category_name: safeExcelText(ticket.category_name),
      assigned_name: safeExcelText(ticket.assigned_name),
      due_at: ticket.due_at ? new Date(ticket.due_at).toLocaleString('id-ID') : ''
    }));
    worksheet.views = [{ state: 'frozen', ySplit: 1 }];
    worksheet.autoFilter = { from: 'A1', to: 'M1' };
    const buffer = await workbook.xlsx.writeBuffer();
    await db.transaction((client) => writeAuditLog(client, {
      actorId: req.user.id, action: 'report.exported', entityType: 'ticket_report',
      details: { ticket_count: tickets.length }
    }));
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="laporan-tiket-${new Date().toISOString().slice(0, 10)}.xlsx"`);
    res.send(Buffer.from(buffer));
  } catch (error) {
    console.error('Error exporting ticket report:', error.message);
    res.status(500).json({ success: false, message: 'Gagal membuat file Excel' });
  }
};

exports.safeExcelText = safeExcelText;
