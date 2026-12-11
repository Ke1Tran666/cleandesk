use crate::model::HealthStatus;

#[derive(Debug, Default, Clone, PartialEq, Eq)]
pub struct ParsedSmartMetrics {
    pub health_status: Option<HealthStatus>,
    pub smart_status_raw: Option<String>,
    pub temperature_c: Option<i32>,
    pub wear_percent: Option<u8>,
    pub power_on_hours: Option<u64>,
    pub media_errors: Option<u64>,
    pub available_spare_percent: Option<u8>,
}

fn read_le_u128_clamped_u64(slice: &[u8]) -> u64 {
    if slice.len() < 16 {
        return 0;
    }
    let mut arr = [0u8; 16];
    arr.copy_from_slice(&slice[..16]);
    let v = u128::from_le_bytes(arr);
    v.min(u64::MAX as u128) as u64
}

/// Parses the official 512-byte NVMe SMART / Health Information Log (Log Page ID 0x02).
/// Reference: NVM Express Base Specification (SMART / Health Information Log).
pub fn parse_nvme_smart_log(log: &[u8]) -> Option<ParsedSmartMetrics> {
    if log.len() < 192 {
        return None;
    }

    let critical_warning = log[0];
    let temp_kelvin = u16::from_le_bytes([log[1], log[2]]);
    let available_spare = log[3];
    let spare_threshold = log[4];
    let percentage_used = log[5];

    // Sanity check: an all-zero buffer means the drive/driver returned empty data
    if critical_warning == 0 && temp_kelvin == 0 && available_spare == 0 && percentage_used == 0 {
        let poh = read_le_u128_clamped_u64(&log[128..144]);
        if poh == 0 {
            return None;
        }
    }

    let temperature_c = if (200..=450).contains(&temp_kelvin) {
        Some(i32::from(temp_kelvin) - 273)
    } else {
        None
    };

    let wear_percent = Some(percentage_used.min(100));
    let power_on_hours = Some(read_le_u128_clamped_u64(&log[128..144]));
    let media_errors = Some(read_le_u128_clamped_u64(&log[160..176]));

    let (health_status, smart_status_raw) = if (critical_warning & 0b0000_1101) != 0 {
        // Bit 0: spare below threshold, Bit 2: reliability degraded, Bit 3: read-only mode
        (
            HealthStatus::Critical,
            format!("Critical Warning (0x{critical_warning:02X})"),
        )
    } else if (critical_warning & 0b0001_0010) != 0
        || percentage_used >= 95
        || (spare_threshold > 0 && available_spare <= spare_threshold)
    {
        (HealthStatus::Warning, "Warning".to_string())
    } else {
        (HealthStatus::Healthy, "Healthy".to_string())
    };

    Some(ParsedSmartMetrics {
        health_status: Some(health_status),
        smart_status_raw: Some(smart_status_raw),
        temperature_c,
        wear_percent,
        power_on_hours,
        media_errors,
        available_spare_percent: if available_spare <= 100 {
            Some(available_spare)
        } else {
            None
        },
    })
}

/// Parses the official 512-byte ATA / SATA SMART Attribute Data table (READ DATA 0xD0).
/// Contains up to 30 attribute entries of 12 bytes each starting at byte offset 2.
pub fn parse_ata_smart_attributes(data: &[u8]) -> Option<ParsedSmartMetrics> {
    if data.len() < 362 {
        return None;
    }

    let mut metrics = ParsedSmartMetrics::default();
    let mut found_any = false;
    let mut error_sectors = 0u64;
    let mut has_error_attr = false;
    let mut temp_primary: Option<i32> = None;
    let mut temp_airflow: Option<i32> = None;
    let mut wear_pct: Option<u8> = None;

    for i in 0..30 {
        let base = 2 + i * 12;
        let id = data[base];
        if id == 0 {
            continue;
        }
        found_any = true;
        let current_val = data[base + 3];
        let raw_bytes = &data[base + 5..base + 11];
        let raw_u48 = u64::from(raw_bytes[0])
            | (u64::from(raw_bytes[1]) << 8)
            | (u64::from(raw_bytes[2]) << 16)
            | (u64::from(raw_bytes[3]) << 24)
            | (u64::from(raw_bytes[4]) << 32)
            | (u64::from(raw_bytes[5]) << 40);

        match id {
            // 0x05 Reallocated Sectors Count, 0xC5 Current Pending, 0xC6 Offline Uncorrectable
            0x05 | 0xC5 | 0xC6 => {
                has_error_attr = true;
                error_sectors = error_sectors.saturating_add(raw_u48 & 0xFFFF_FFFF);
            }
            // 0x09 Power-On Hours
            0x09 => {
                // Lower 32 bits hold hours on standard ATA drives
                metrics.power_on_hours = Some(raw_u48 & 0xFFFF_FFFF);
            }
            // 0xC2 Temperature Celsius (low byte is current temperature)
            0xC2 => {
                let c = i32::from(raw_bytes[0]);
                if (1..=110).contains(&c) {
                    temp_primary = Some(c);
                }
            }
            // 0xBE Airflow Temperature
            0xBE => {
                let c = i32::from(raw_bytes[0]);
                if (1..=110).contains(&c) {
                    temp_airflow = Some(c);
                }
            }
            // 0xE7 SSD Life Left, 0xE9 Media Wearout Indicator, 0xAD/0xB1 Wear Leveling, 0xCA Percent Lifetime Used
            0xCA => {
                // Percent Lifetime Used directly in raw low byte or (100 - current)
                let used = if raw_bytes[0] <= 100 {
                    raw_bytes[0]
                } else {
                    100u8.saturating_sub(current_val.min(100))
                };
                wear_pct = Some(used);
            }
            0xE7 | 0xE9 | 0xAD | 0xB1 | 0xF5
                if wear_pct.is_none() && (1..=100).contains(&current_val) =>
            {
                wear_pct = Some(100u8.saturating_sub(current_val));
            }
            _ => {}
        }
    }

    if !found_any {
        return None;
    }

    metrics.temperature_c = temp_primary.or(temp_airflow);
    metrics.wear_percent = wear_pct;
    if has_error_attr {
        metrics.media_errors = Some(error_sectors);
    }

    let (status, label) = if error_sectors >= 50 || wear_pct.is_some_and(|w| w >= 98) {
        (HealthStatus::Critical, "Critical".to_string())
    } else if error_sectors > 0 || wear_pct.is_some_and(|w| w >= 90) {
        (HealthStatus::Warning, "Warning".to_string())
    } else {
        (HealthStatus::Healthy, "Healthy".to_string())
    };

    metrics.health_status = Some(status);
    metrics.smart_status_raw = Some(label);
    Some(metrics)
}

/// Extracts (model, serial) from a 4096-byte NVMe Identify Controller response (CNS = 0x01).
/// NVMe spec: Serial Number is bytes 4..24 (20 ASCII bytes), Model Number is bytes 24..64 (40 ASCII bytes).
pub fn parse_nvme_identify_controller(data: &[u8]) -> Option<(String, Option<String>)> {
    if data.len() < 64 {
        return None;
    }
    let serial = String::from_utf8_lossy(&data[4..24]).trim().to_string();
    let model = String::from_utf8_lossy(&data[24..64]).trim().to_string();
    if model.is_empty() || !model.bytes().all(|b| (0x20..=0x7E).contains(&b)) {
        return None;
    }
    let serial_opt = if !serial.is_empty() && serial.bytes().all(|b| (0x20..=0x7E).contains(&b)) {
        Some(serial)
    } else {
        None
    };
    Some((model, serial_opt))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_nvme_512_byte_smart_health_log() {
        let mut log = [0u8; 512];
        log[0] = 0; // no critical warnings
        let kelvin: u16 = 315; // 42 C
        log[1..3].copy_from_slice(&kelvin.to_le_bytes());
        log[3] = 100; // 100% spare
        log[4] = 10; // 10% threshold
        log[5] = 4; // 4% wear used
        log[128..144].copy_from_slice(&1_350u128.to_le_bytes()); // 1350 power-on hours
        log[160..176].copy_from_slice(&2u128.to_le_bytes()); // 2 media errors

        let parsed = parse_nvme_smart_log(&log).unwrap();
        assert_eq!(parsed.health_status, Some(HealthStatus::Healthy));
        assert_eq!(parsed.temperature_c, Some(42));
        assert_eq!(parsed.wear_percent, Some(4));
        assert_eq!(parsed.power_on_hours, Some(1350));
        assert_eq!(parsed.media_errors, Some(2));
    }

    #[test]
    fn parses_ata_512_byte_smart_attributes() {
        let mut data = [0u8; 512];
        // Attr 0: Power-On Hours (0x09) = 2400
        data[2] = 0x09;
        data[5] = 98;
        data[7..11].copy_from_slice(&2_400u32.to_le_bytes());

        // Attr 1: Temperature (0xC2) = 38 C
        let off1 = 2 + 12;
        data[off1] = 0xC2;
        data[off1 + 3] = 62;
        data[off1 + 5] = 38;

        // Attr 2: SSD Life Left (0xE7) = 93% remaining -> 7% wear
        let off2 = 2 + 24;
        data[off2] = 0xE7;
        data[off2 + 3] = 93;

        // Attr 3: Reallocated Sectors (0x05) = 0
        let off3 = 2 + 36;
        data[off3] = 0x05;
        data[off3 + 3] = 100;

        let parsed = parse_ata_smart_attributes(&data).unwrap();
        assert_eq!(parsed.health_status, Some(HealthStatus::Healthy));
        assert_eq!(parsed.temperature_c, Some(38));
        assert_eq!(parsed.wear_percent, Some(7));
        assert_eq!(parsed.power_on_hours, Some(2400));
        assert_eq!(parsed.media_errors, Some(0));
    }
}
